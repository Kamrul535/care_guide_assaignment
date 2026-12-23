"""Prometheus metrics definitions using prometheus_client with bounded label cardinality."""

from __future__ import annotations

from prometheus_client import CollectorRegistry, Counter, Gauge, Histogram, generate_latest

DEFAULT_LATENCY_BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0)


class ServiceMetrics:
    """Isolated Prometheus registry matching Grafana dashboards and alerts.yml."""

    def __init__(self, *, version: str, environment: str) -> None:
        self.registry = CollectorRegistry(auto_describe=True)

        self.app_info = Gauge(
            "app_info",
            "Static build and environment metadata for the service.",
            ["version", "environment"],
            registry=self.registry,
        )
        self.app_info.labels(version=version, environment=environment).set(1)

        self.requests_total = Counter(
            "http_requests_total",
            "Total number of HTTP requests handled.",
            ["method", "route", "status_code"],
            registry=self.registry,
        )

        self.errors_total = Counter(
            "http_request_errors_total",
            "Total number of HTTP error responses (4xx/5xx).",
            ["method", "route", "status_code", "error_type"],
            registry=self.registry,
        )

        self.request_duration_seconds = Histogram(
            "http_request_duration_seconds",
            "HTTP request latency in seconds.",
            ["method", "route"],
            buckets=DEFAULT_LATENCY_BUCKETS,
            registry=self.registry,
        )

    def observe_request(
        self,
        *,
        method: str,
        route: str,
        status_code: int,
        duration_seconds: float,
    ) -> None:
        safe_method = method.upper()[:12]
        safe_route = route or "unmatched"
        status_str = str(status_code)

        self.requests_total.labels(
            method=safe_method,
            route=safe_route,
            status_code=status_str,
        ).inc()

        if status_code >= 400:
            error_type = "server" if status_code >= 500 else "client"
            self.errors_total.labels(
                method=safe_method,
                route=safe_route,
                status_code=status_str,
                error_type=error_type,
            ).inc()

        self.request_duration_seconds.labels(
            method=safe_method,
            route=safe_route,
        ).observe(max(0.0, duration_seconds))

    def render_prometheus(self) -> bytes:
        return generate_latest(self.registry)
