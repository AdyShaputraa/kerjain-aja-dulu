#!/bin/sh
# Backs up PostgreSQL into a custom-format dump, encrypts it optionally, and
# writes a manifest used by restore verification.
set -eu
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
PREFIX="${BACKUP_PREFIX:-kad}"
PG_DUMP_BIN="${PG_DUMP:-pg_dump}"
PSQL_BIN="${PSQL:-psql}"
OPENSSL_BIN="${OPENSSL:-openssl}"

command -v "$PG_DUMP_BIN" >/dev/null 2>&1 || {
  echo "backup: $PG_DUMP_BIN is required" >&2
  exit 1
}
command -v "$PSQL_BIN" >/dev/null 2>&1 || {
  echo "backup: $PSQL_BIN is required" >&2
  exit 1
}

SERVER_VERSION_NUM="$("$PSQL_BIN" "$DATABASE_URL" --no-psqlrc -At -c "SHOW server_version_num;")"
SERVER_MAJOR="$((SERVER_VERSION_NUM / 10000))"
PG_DUMP_MAJOR="$("$PG_DUMP_BIN" --version | awk '{print $3}' | cut -d. -f1)"

if [ "$PG_DUMP_MAJOR" != "$SERVER_MAJOR" ]; then
  echo "backup: warning: pg_dump major ($PG_DUMP_MAJOR) differs from PostgreSQL server major ($SERVER_MAJOR)" >&2
  echo "backup: restore.sh will strip newer-client preamble settings; matching majors is recommended" >&2
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
BASE="$BACKUP_DIR/$PREFIX-$STAMP.dump"
MANIFEST="$BASE.manifest"
SOURCE="$BASE"

MANIFEST_SQL="
SELECT 'organizations', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM organizations
UNION ALL SELECT 'users', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM users
UNION ALL SELECT 'memberships', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM memberships
UNION ALL SELECT 'projects', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM projects
UNION ALL SELECT 'boards', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM boards
UNION ALL SELECT 'lists', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM lists
UNION ALL SELECT 'cards', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM cards
UNION ALL SELECT 'comments', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM comments
UNION ALL SELECT 'notifications', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM notifications
UNION ALL SELECT 'audit_logs', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM audit_logs
ORDER BY 1;
"

echo "backup: dumping database to $BASE"
"$PG_DUMP_BIN" --dbname="$DATABASE_URL" --format=custom --compress=9 --no-owner \
  --no-acl --file="$BASE"

echo "backup: writing manifest $MANIFEST"
"$PSQL_BIN" "$DATABASE_URL" --no-psqlrc -At -F '|' -c "$MANIFEST_SQL" >"$MANIFEST"

if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE_FILE:-}" ]; then
  [ -r "$BACKUP_ENCRYPTION_PASSPHRASE_FILE" ] || {
    echo "backup: cannot read BACKUP_ENCRYPTION_PASSPHRASE_FILE" >&2
    exit 1
  }
  BACKUP_ENCRYPTION_PASSPHRASE="$(head -n 1 "$BACKUP_ENCRYPTION_PASSPHRASE_FILE")"
fi

if [ -n "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
  command -v "$OPENSSL_BIN" >/dev/null 2>&1 || {
    echo "backup: $OPENSSL_BIN is required for encrypted backups" >&2
    exit 1
  }
  echo "backup: encrypting dump"
  export BACKUP_ENCRYPTION_PASSPHRASE
  "$OPENSSL_BIN" enc -aes-256-cbc -salt -pbkdf2 -iter 200000 \
    -pass env:BACKUP_ENCRYPTION_PASSPHRASE -in "$BASE" -out "$BASE.enc"
  rm -f "$BASE"
  SOURCE="$BASE.enc"
fi

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$SOURCE" | awk '{print $1}' >"$SOURCE.sha256"
else
  shasum -a 256 "$SOURCE" | awk '{print $1}' >"$SOURCE.sha256"
fi

if [ "$RETENTION_DAYS" -gt 0 ]; then
  find "$BACKUP_DIR" -type f -name "$PREFIX-*" -mtime "+$RETENTION_DAYS" -delete
fi

echo "backup: ok"
echo "backup_file=$SOURCE"
echo "manifest_file=$MANIFEST"
echo "sha256_file=$SOURCE.sha256"
