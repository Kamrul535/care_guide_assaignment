"""Structured JSON stdout logging formatter for Loki / CloudWatch ingestion."""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

EXTRA_FIELDS = ("requestId", "method", "path", "statusCode", "durationMs", "error", "signal")


class JsonLogFormatter(logging.Formatter):
    """Formats log records as single-line JSON matching Alloy & Loki parsing rules."""

    def __init__(self, service: str, env: str, version: str) -> None:
        super().__init__()
        self.service = service
        self.env = env
        self.version = version

    def format(self, record: logging.LogRecord) -> str:
        level = record.levelname.lower()
        if level == "warning":
            level = "warn"

        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "level": level,
            "message": record.getMessage(),
            "service": self.service,
            "env": self.env,
            "version": self.version,
        }

        for field in EXTRA_FIELDS:
            if hasattr(record, field):
                payload[field] = getattr(record, field)

        if record.exc_info and record.exc_info[1] is not None:
            payload["error"] = str(record.exc_info[1])

        return json.dumps(payload, separators=(",", ":"), ensure_ascii=False)


def configure_logger(
    name: str,
    *,
    level: str,
    service: str,
    env: str,
    version: str,
) -> logging.Logger:
    """Configure a stdout logger emitting structured JSON lines."""
    logger = logging.getLogger(name)
    logger.setLevel(level)
    logger.propagate = False

    if logger.handlers:
        logger.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(level)
    handler.setFormatter(JsonLogFormatter(service=service, env=env, version=version))
    logger.addHandler(handler)
    return logger
