#!/usr/bin/env bash
# Backup of the MongoDB database with mongodump (consistent enough to run while the site is up).
#
# Usage: scripts/backup-db.sh [backup-dir]
#   backup-dir  default: ./backups
# Env: DATABASE_URL (or read from .env), KEEP_DAYS (default 14) removes backups older than that.
# Restore: mongorestore --uri "$DATABASE_URL" --gzip --archive=<file> --drop
set -euo pipefail

dest="${1:-./backups}"
keep_days="${KEEP_DAYS:-14}"

url="${DATABASE_URL:-}"
if [ -z "$url" ] && [ -f .env ]; then
  url="$(grep -E '^DATABASE_URL=' .env | tail -n1 | cut -d= -f2- | tr -d '"'"'"'')"
fi
[ -n "$url" ] || { echo "DATABASE_URL is not set (environment or .env)" >&2; exit 1; }
command -v mongodump >/dev/null || { echo "mongodump is not installed (MongoDB Database Tools)" >&2; exit 1; }

mkdir -p "$dest"
out="$dest/ooo-$(date +%Y%m%d-%H%M%S).archive.gz"

mongodump --uri "$url" --gzip --archive="$out" --quiet
echo "wrote $out"

find "$dest" -maxdepth 1 -name '*.archive.gz' -mtime +"$keep_days" -print -delete
