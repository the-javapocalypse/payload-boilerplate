#!/usr/bin/env bash
# Dedicated local MinIO for this project (separate from any other project's MinIO).
# API :9100, console :9101, data in .data/minio. Root credentials come from .data/minio.env
# (MINIO_ROOT_USER / MINIO_ROOT_PASSWORD) or the environment.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .data/minio.env ] && set -a && . .data/minio.env && set +a
: "${MINIO_ROOT_USER:?set MINIO_ROOT_USER (or create .data/minio.env)}"
: "${MINIO_ROOT_PASSWORD:?set MINIO_ROOT_PASSWORD (or create .data/minio.env)}"
mkdir -p .data/minio
exec minio server .data/minio --address :9100 --console-address :9101
