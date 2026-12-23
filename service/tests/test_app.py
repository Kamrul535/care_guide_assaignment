"""Pytest endpoint tests for the FastAPI microservice."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.config import AppConfig
from app.main import ServiceState, create_app


def _make_client(
    *,
    version: str = "1.2.3",
    environment: str = "test",
    shutting_down: bool = False,
) -> tuple[TestClient, ServiceState]:
    cfg = AppConfig(
        port=8080,
        host="127.0.0.1",
        log_level="INFO",
        environment=environment,
        version=version,
        service_name="devops-task-service",
    )
    state = ServiceState(shutting_down=shutting_down)
    app = create_app(config=cfg, state=state)
    return TestClient(app), state


def test_root_returns_greeting_status_and_version() -> None:
    client, _ = _make_client(version="2.4.0")
    res = client.get("/")
    assert res.status_code == 200
    assert res.headers.get("x-request-id")
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.json() == {
        "message": "Hello from DevOps Task!",
        "status": "running",
        "version": "2.4.0",
    }


def test_health_returns_200_when_ready_and_503_when_draining() -> None:
    client, state = _make_client()

    ok_res = client.get("/health")
    assert ok_res.status_code == 200
    ok_body = ok_res.json()
    assert ok_body["status"] == "ok"
    assert ok_body["environment"] == "test"

    state.shutting_down = True
    drain_res = client.get("/health")
    assert drain_res.status_code == 503
    assert drain_res.json()["status"] == "shutting_down"


def test_metrics_exposes_prometheus_counters_errors_and_histogram() -> None:
    client, _ = _make_client(version="1.2.3", environment="test")
    client.get("/")
    client.get("/does-not-exist")

    res = client.get("/metrics")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/plain;")

    body = res.text
    assert "# TYPE http_requests_total counter" in body
    assert 'http_requests_total{method="GET",route="/",status_code="200"} 1.0' in body
    assert (
        'http_request_errors_total{error_type="client",method="GET",'
        'route="unmatched",status_code="404"} 1.0' in body
    ) or (
        'http_request_errors_total{method="GET",route="unmatched",'
        'status_code="404",error_type="client"} 1.0' in body
    )
    assert "# TYPE http_request_duration_seconds histogram" in body
    assert 'http_request_duration_seconds_bucket{le="0.05",method="GET",route="/"}' in body or (
        'http_request_duration_seconds_bucket{method="GET",route="/",le="0.05"}' in body
    )
    assert 'app_info{environment="test",version="1.2.3"} 1.0' in body or (
        'app_info{version="1.2.3",environment="test"} 1.0' in body
    )


def test_unknown_route_returns_404_json() -> None:
    client, _ = _make_client()
    res = client.get("/missing-path")
    assert res.status_code == 404
    assert res.json()["error"] == "Not Found"


def test_lifespan_and_request_id_passthrough() -> None:
    client, _ = _make_client(version="1.0.0", environment="staging")
    with client:
        res = client.get("/", headers={"x-request-id": "trace-abc-1234"})
        assert res.status_code == 200
        assert res.headers.get("x-request-id") == "trace-abc-1234"
