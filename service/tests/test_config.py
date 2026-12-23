"""Unit tests for config parsing and structured JSON logger (stdlib unittest compatible)."""

from __future__ import annotations

import json
import logging
import unittest

from app.config import load_config, parse_log_level, parse_port
from app.logger import JsonLogFormatter


class TestConfigParsing(unittest.TestCase):
    def test_defaults_when_env_empty(self) -> None:
        cfg = load_config({})
        self.assertEqual(cfg.port, 8080)
        self.assertEqual(cfg.log_level, "INFO")
        self.assertEqual(cfg.environment, "development")
        self.assertEqual(cfg.version, "1.0.0")
        self.assertEqual(cfg.shutdown_timeout_seconds, 10)

    def test_custom_env_values(self) -> None:
        cfg = load_config(
            {
                "PORT": "9000",
                "LOG_LEVEL": "debug",
                "APP_ENV": "staging",
                "APP_VERSION": "2.1.0",
                "SHUTDOWN_TIMEOUT_SECONDS": "15",
            }
        )
        self.assertEqual(cfg.port, 9000)
        self.assertEqual(cfg.log_level, "DEBUG")
        self.assertEqual(cfg.environment, "staging")
        self.assertEqual(cfg.version, "2.1.0")
        self.assertEqual(cfg.shutdown_timeout_seconds, 15)

    def test_rejects_invalid_port(self) -> None:
        for bad in ("0", "99999", "abc"):
            with self.assertRaises(ValueError):
                parse_port(bad)

    def test_normalizes_and_validates_log_level(self) -> None:
        self.assertEqual(parse_log_level("warn"), "WARNING")
        self.assertEqual(parse_log_level("ERROR"), "ERROR")
        with self.assertRaises(ValueError):
            parse_log_level("verbose")


class TestJsonLogFormatter(unittest.TestCase):
    def test_emits_valid_json_with_extra_fields(self) -> None:
        formatter = JsonLogFormatter(service="devops-task-service", env="test", version="1.2.3")
        record = logging.LogRecord(
            name="test",
            level=logging.WARNING,
            pathname=__file__,
            lineno=1,
            msg="HTTP client error",
            args=(),
            exc_info=None,
        )
        record.requestId = "req-1234"
        record.method = "GET"
        record.path = "unmatched"
        record.statusCode = 404
        record.durationMs = 2.4

        parsed = json.loads(formatter.format(record))
        self.assertEqual(parsed["level"], "warn")
        self.assertEqual(parsed["service"], "devops-task-service")
        self.assertEqual(parsed["env"], "test")
        self.assertEqual(parsed["version"], "1.2.3")
        self.assertEqual(parsed["path"], "unmatched")
        self.assertEqual(parsed["statusCode"], 404)
        self.assertEqual(parsed["requestId"], "req-1234")


if __name__ == "__main__":
    unittest.main()
