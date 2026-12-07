#!/usr/bin/env bash
# Online backup of the SQLite database using sqlite3's .backup (safe while the site is running).
#
# Usage: scripts/backup-db.sh [db-file] [backup-dir]
#   db-file     default: path from DATABASE_URL (file:...) in the environment or .env, else ./ooo.db
#   backup-dir  default: ./backups
# Env: KEEP_DAYS (default 14) removes backups older than that.
set -euo pipefail

db="${1:-}"
dest="${2:-./backups}"
keep_days="${KEEP_DAYS:-14}"

if [ -z "$db" ]; then
  url="${DATABASE_URL:-}"
  if [ -z "$url" ] && [ -f .env ]; then
    url="$(grep -E '^DATABASE_URL=' .env | tail -n1 | cut -d= -f2- | tr -d '"'"'"'')"
  fi
  db="${url#file:}"
  db="${db:-./ooo.db}"
fi

command -v sqlite3 >/dev/null || { echo "sqlite3 is not installed" >&2; exit 1; }
[ -f "$db" ] || { echo "database not found: $db" >&2; exit 1; }

mkdir -p "$dest"
stamp="$(date +%Y%m%d-%H%M%S)"
out="$dest/$(basename "${db%.db}")-$stamp.db"

sqlite3 "$db" ".timeout 10000" ".backup '$out'"
check="$(sqlite3 "$out" 'PRAGMA integrity_check;')"
if [ "$check" != "ok" ]; then
  echo "backup failed integrity check: $check" >&2
  rm -f "$out"
  exit 1
fi
gzip -f "$out"
echo "wrote $out.gz"

find "$dest" -maxdepth 1 -name '*.db.gz' -mtime +"$keep_days" -print -delete
