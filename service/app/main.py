"""FastAPI application factory with health probes, Prometheus metrics, and graceful shutdown."""

from __future__ import annotations

import re
import signal
import time
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import AppConfig, load_config
from app.logger import configure_logger
from app.metrics import ServiceMetrics

REQUEST_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{4,64}$")
PROMETHEUS_CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8"


@dataclass
class ServiceState:
    shutting_down: bool = False
    started_at: float = 0.0

    def __post_init__(self) -> None:
        if self.started_at == 0.0:
            self.started_at = time.monotonic()


def _resolve_route_label(request: Request) -> str:
    """Return normalized FastAPI route template to avoid high-cardinality metric labels."""
    route = request.scope.get("route")
    path = getattr(route, "path", None)
    if isinstance(path, str) and path:
        return path
    return "unmatched"


def create_app(
    config: AppConfig | None = None,
    state: ServiceState | None = None,
    metrics: ServiceMetrics | None = None,
) -> FastAPI:
    """Create and configure the FastAPI service instance."""
    cfg = config or load_config()
    svc_state = state or ServiceState()
    svc_metrics = metrics or ServiceMetrics(version=cfg.version, environment=cfg.environment)
    logger = configure_logger(
        "devops_task_service",
        level=cfg.log_level,
        service=cfg.service_name,
        env=cfg.environment,
        version=cfg.version,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        def _mark_draining(signum: int, _frame: Any) -> None:
            sig_name = signal.Signals(signum).name
            if not svc_state.shutting_down:
                svc_state.shutting_down = True
                logger.info(
                    "Received termination signal; starting graceful shutdown",
                    extra={"signal": sig_name},
                )

        # Register SIGTERM/SIGINT awareness so /health flips to 503 during drain
        try:
            prev_term = signal.getsignal(signal.SIGTERM)
            prev_int = signal.getsignal(signal.SIGINT)

            def _wrapped_term(signum: int, frame: Any) -> None:
                _mark_draining(signum, frame)
                if callable(prev_term):
                    prev_term(signum, frame)

            def _wrapped_int(signum: int, frame: Any) -> None:
                _mark_draining(signum, frame)
                if callable(prev_int):
                    prev_int(signum, frame)

            signal.signal(signal.SIGTERM, _wrapped_term)
            signal.signal(signal.SIGINT, _wrapped_int)
        except ValueError:
            # Signal handlers can only be registered on the main thread (e.g. unit tests)
            pass

        logger.info("Service started and ready")
        yield
        svc_state.shutting_down = True
        logger.info("Service shutdown complete")

    app = FastAPI(
        title="DevOps Assessment Service",
        version=cfg.version,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    app.state.config = cfg
    app.state.service_state = svc_state
    app.state.metrics = svc_metrics

    @app.middleware("http")
    async def observability_middleware(
        request: Request,
        call_next: Callable[[Request], Any],
    ) -> Response:
        incoming_id = request.headers.get("x-request-id")
        request_id = (
            incoming_id
            if incoming_id and REQUEST_ID_PATTERN.match(incoming_id)
            else str(uuid.uuid4())
        )
        start = time.perf_counter()

        response: Response = await call_next(request)
        duration_seconds = time.perf_counter() - start
        duration_ms = round(duration_seconds * 1000, 2)
        route_label = _resolve_route_label(request)

        response.headers["X-Request-Id"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"

        # Exclude Prometheus scrapes from distorting application traffic rates
        if route_label != "/metrics":
            svc_metrics.observe_request(
                method=request.method,
                route=route_label,
                status_code=response.status_code,
                duration_seconds=duration_seconds,
            )

        extra = {
            "requestId": request_id,
            "method": request.method,
            "path": route_label,
            "statusCode": response.status_code,
            "durationMs": duration_ms,
        }
        if response.status_code >= 500:
            logger.error("HTTP request failed", extra=extra)
        elif response.status_code >= 400:
            logger.warning("HTTP client error", extra=extra)
        else:
            logger.info("HTTP request completed", extra=extra)

        return response

    @app.get("/")
    async def root() -> dict[str, str]:
        return {
            "message": "Hello from DevOps Task!",
            "status": "running",
            "version": cfg.version,
        }

    @app.get("/health")
    async def health() -> JSONResponse:
        status_code = 503 if svc_state.shutting_down else 200
        status_text = "shutting_down" if svc_state.shutting_down else "ok"
        return JSONResponse(
            status_code=status_code,
            content={
                "status": status_text,
                "service": cfg.service_name,
                "environment": cfg.environment,
                "version": cfg.version,
                "uptimeSeconds": int(time.monotonic() - svc_state.started_at),
                "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            },
        )

    @app.get("/metrics")
    async def metrics_endpoint() -> PlainTextResponse:
        return PlainTextResponse(
            content=svc_metrics.render_prometheus().decode("utf-8"),
            headers={
                "Content-Type": PROMETHEUS_CONTENT_TYPE,
                "Cache-Control": "no-store",
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        _request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        if exc.status_code == 404:
            return JSONResponse(
                status_code=404,
                content={
                    "error": "Not Found",
                    "message": "The requested endpoint does not exist.",
                },
            )
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": "HTTP Error", "message": str(exc.detail)},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request,
        _exc: RequestValidationError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"error": "Bad Request", "message": "Invalid request payload."},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled request error", extra={"error": str(exc)})
        return JSONResponse(
            status_code=500,
            content={
                "error": "Internal Server Error",
                "message": "An unexpected error occurred.",
            },
        )

    return app


def run() -> None:
    """Entrypoint running Uvicorn with graceful shutdown timeout from env."""
    import uvicorn

    cfg = load_config()
    uvicorn.run(
        create_app(cfg),
        host=cfg.host,
        port=cfg.port,
        log_config=None,  # Disable default plain-text logs; emit structured JSON only
        timeout_graceful_shutdown=cfg.shutdown_timeout_seconds,
        server_header=False,
    )


app = create_app()

if __name__ == "__main__":
    run()
