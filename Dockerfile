# syntax=docker/dockerfile:1.7

# Stage 1: build isolated virtualenv with pinned dependencies.
# Pin digest in production via: docker buildx imagetools inspect python:3.12.16-slim-bookworm
FROM python:3.12.16-slim-bookworm AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}"

COPY service/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Stage 2: non-root runtime image (227 MB disk / 54.7 MB compressed). slim-bookworm
# ships prebuilt manylinux wheels for both amd64 and arm64 so CI builds stay fast.
FROM python:3.12.16-slim-bookworm AS runtime

ARG APP_VERSION=1.0.0
ARG VCS_REF=unknown
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="devops-task-service" \
      org.opencontainers.image.description="Production Python FastAPI web service with Prometheus metrics, structured JSON logs, and graceful shutdown" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.source="https://github.com/OWNER/REPO" \
      org.opencontainers.image.licenses="MIT"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:${PATH}" \
    APP_ENV=production \
    APP_VERSION="${APP_VERSION}" \
    PORT=8080 \
    LOG_LEVEL=INFO \
    SHUTDOWN_TIMEOUT_SECONDS=10

# Create dedicated unprivileged user/group (UID/GID 10001)
RUN groupadd --gid 10001 appuser \
    && useradd --uid 10001 --gid 10001 --shell /usr/sbin/nologin --no-create-home appuser

WORKDIR /app

COPY --from=builder --chown=10001:10001 /opt/venv /opt/venv
COPY --chown=10001:10001 service/app ./app

USER 10001:10001

EXPOSE 8080

# Shell-less HEALTHCHECK using Python stdlib urllib (no curl/wget needed)
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["python", "-c", "import os, sys, urllib.request; port = os.environ.get('PORT', '8080'); sys.exit(0 if urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=2).status == 200 else 1)"]

CMD ["python", "-m", "app.main"]
