#!/bin/sh
# Restores a backup into an empty database and verifies the manifest.
set -eu
umask 077

: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required}"
BACKUP_FILE="${1:-}"

if [ -z "$BACKUP_FILE" ]; then
  echo "usage: restore.sh <backup-file>" >&2
  exit 1
fi

if [ ! -f "$BACKUP_FILE" ]; then
  echo "restore: backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

if [ -n "${DATABASE_URL:-}" ] && [ "$DATABASE_URL" = "$RESTORE_DATABASE_URL" ]; then
  echo "restore: refusing to overwrite DATABASE_URL; set RESTORE_DATABASE_URL to a scratch database" >&2
  exit 1
fi

PG_RESTORE_BIN="${PG_RESTORE:-pg_restore}"
PSQL_BIN="${PSQL:-psql}"
OPENSSL_BIN="${OPENSSL:-openssl}"
VERIFY_SCRIPT="${RESTORE_VERIFY_SCRIPT:-$(dirname "$0")/verify.sh}"

command -v "$PG_RESTORE_BIN" >/dev/null 2>&1 || {
  echo "restore: $PG_RESTORE_BIN is required" >&2
  exit 1
}
command -v "$PSQL_BIN" >/dev/null 2>&1 || {
  echo "restore: $PSQL_BIN is required" >&2
  exit 1
}

MANIFEST="${RESTORE_MANIFEST:-${BACKUP_FILE%.enc}.manifest}"

if [ ! -f "$MANIFEST" ]; then
  echo "restore: manifest not found: $MANIFEST" >&2
  exit 1
fi

if [ -f "$BACKUP_FILE.sha256" ]; then
  EXPECTED="$(cat "$BACKUP_FILE.sha256")"
  if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"
  else
    ACTUAL="$(shasum -a 256 "$BACKUP_FILE" | awk '{print $1}')"
  fi

  if [ "$EXPECTED" != "$ACTUAL" ]; then
    echo "restore: checksum mismatch for $BACKUP_FILE" >&2
    exit 1
  fi
fi

TABLE_COUNT="$("$PSQL_BIN" "$RESTORE_DATABASE_URL" --no-psqlrc -At \
  -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")"

if [ "$TABLE_COUNT" != "0" ] && [ "${RESTORE_FORCE:-0}" != "1" ]; then
  echo "restore: $RESTORE_DATABASE_URL is not empty ($TABLE_COUNT tables); use RESTORE_FORCE=1 only for an intentional overwrite" >&2
  exit 1
fi

WORK_FILE="$BACKUP_FILE"
CLEANUP=""
if [ "${BACKUP_FILE##*.}" = "enc" ]; then
  if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_FILE:-}" ]; then
    BACKUP_ENCRYPTION_PASSPHRASE="$(head -n 1 "$BACKUP_ENCRYPTION_PASSPHRASE_FILE")"
  fi

  : "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE is required for encrypted backups}"

  WORK_FILE="$(mktemp "${TMPDIR:-/tmp}/kad-restore.XXXXXX.dump")"
  CLEANUP="$WORK_FILE"
  trap 'rm -f "$CLEANUP"' EXIT INT TERM

  echo "restore: decrypting backup"
  export BACKUP_ENCRYPTION_PASSPHRASE
  "$OPENSSL_BIN" enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in "$BACKUP_FILE" -out "$WORK_FILE"
fi

echo "restore: restoring into $RESTORE_DATABASE_URL"
SERVER_VERSION_NUM="$("$PSQL_BIN" "$RESTORE_DATABASE_URL" --no-psqlrc -At -c "SHOW server_version_num;")"
SERVER_MAJOR="$((SERVER_VERSION_NUM / 10000))"
PG_RESTORE_MAJOR="$("$PG_RESTORE_BIN" --version | awk '{print $3}' | cut -d. -f1)"

if [ "$PG_RESTORE_MAJOR" -gt "$SERVER_MAJOR" ]; then
  # pg_restore from a newer major emits SET transaction_timeout, which older
  # servers reject. Render SQL first so the preamble can be removed safely.
  SQL_FILE="$(mktemp "${TMPDIR:-/tmp}/kad-restore-sql.XXXXXX")"
  FILTERED_FILE="$(mktemp "${TMPDIR:-/tmp}/kad-restore-filtered.XXXXXX")"
  CLEANUP="$CLEANUP $SQL_FILE $FILTERED_FILE"
  trap 'rm -f $CLEANUP' EXIT INT TERM

  echo "restore: rendering SQL for a newer PostgreSQL client"
  "$PG_RESTORE_BIN" --clean --if-exists --no-owner --no-acl --file="$SQL_FILE" "$WORK_FILE"
  grep -v '^SET transaction_timeout' "$SQL_FILE" >"$FILTERED_FILE"
  "$PSQL_BIN" "$RESTORE_DATABASE_URL" --no-psqlrc -v ON_ERROR_STOP=1 -f "$FILTERED_FILE"
else
  "$PG_RESTORE_BIN" --dbname="$RESTORE_DATABASE_URL" --clean --if-exists --no-owner \
    --no-acl "$WORK_FILE"
fi

echo "restore: verifying manifest"
RESTORE_DATABASE_URL="$RESTORE_DATABASE_URL" PSQL="$PSQL_BIN" \
  sh "$VERIFY_SCRIPT" "$MANIFEST" "$RESTORE_DATABASE_URL"

echo "restore: ok"
