"""Environment-driven application configuration with strict validation."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass

VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "WARN", "ERROR", "CRITICAL"})


def parse_port(raw: str | None, fallback: int = 8080) -> int:
    """Parse and validate TCP port number from environment."""
    if raw is None or raw.strip() == "":
        return fallback
    try:
        value = int(raw.strip(), 10)
    except ValueError as exc:
        raise ValueError(f'Invalid PORT value "{raw}". Expected integer 1..65535.') from exc
    if value < 1 or value > 65535:
        raise ValueError(f'Invalid PORT value "{raw}". Expected integer 1..65535.')
    return value


def parse_positive_int(raw: str | None, fallback: int, name: str) -> int:
    """Parse and validate a strictly positive integer environment variable."""
    if raw is None or raw.strip() == "":
        return fallback
    try:
        value = int(raw.strip(), 10)
    except ValueError as exc:
        raise ValueError(f'Invalid {name} value "{raw}". Expected positive integer.') from exc
    if value < 1:
        raise ValueError(f'Invalid {name} value "{raw}". Expected positive integer.')
    return value


def parse_log_level(raw: str | None, fallback: str = "INFO") -> str:
    """Parse and normalize log level (maps WARN -> WARNING for stdlib logging)."""
    if raw is None or raw.strip() == "":
        return fallback
    normalized = raw.strip().upper()
    if normalized not in VALID_LOG_LEVELS:
        raise ValueError(
            f'Invalid LOG_LEVEL value "{raw}". Expected one of: debug, info, warn, error, critical.'
        )
    return "WARNING" if normalized == "WARN" else normalized


@dataclass(frozen=True)
class AppConfig:
    port: int = 8080
    host: str = "0.0.0.0"
    log_level: str = "INFO"
    environment: str = "development"
    version: str = "1.0.0"
    service_name: str = "devops-task-service"
    shutdown_timeout_seconds: int = 10


def load_config(env: Mapping[str, str] | None = None) -> AppConfig:
    """Load validated service configuration from environment variables."""
    source = os.environ if env is None else env
    return AppConfig(
        port=parse_port(source.get("PORT"), 8080),
        host=(source.get("HOST") or "0.0.0.0").strip(),
        log_level=parse_log_level(source.get("LOG_LEVEL"), "INFO"),
        environment=(source.get("APP_ENV") or source.get("ENVIRONMENT") or "development").strip(),
        version=(source.get("APP_VERSION") or "1.0.0").strip(),
        service_name=(source.get("SERVICE_NAME") or "devops-task-service").strip(),
        shutdown_timeout_seconds=parse_positive_int(
            source.get("SHUTDOWN_TIMEOUT_SECONDS"), 10, "SHUTDOWN_TIMEOUT_SECONDS"
        ),
    )
