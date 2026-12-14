#!/bin/sh
# Compares row counts and id checksums from a backup manifest with a database.
set -eu

MANIFEST="${1:-}"
DATABASE_URL="${2:-${RESTORE_DATABASE_URL:-}}"
PSQL_BIN="${PSQL:-psql}"

if [ -z "$MANIFEST" ] || [ ! -f "$MANIFEST" ]; then
  echo "verify: manifest file is required" >&2
  exit 1
fi

if [ -z "$DATABASE_URL" ]; then
  echo "verify: database URL is required" >&2
  exit 1
fi

TABLES="organizations users memberships projects boards lists cards comments notifications audit_logs"
SQL=""

for TABLE in $TABLES; do
  PART="SELECT '$TABLE', count(*), coalesce(md5(string_agg(id::text, '' ORDER BY id)), '') FROM $TABLE"
  if [ -z "$SQL" ]; then
    SQL="$PART"
  else
    SQL="$SQL UNION ALL $PART"
  fi
done

SQL="$SQL ORDER BY 1;"
ACTUAL="$(mktemp "${TMPDIR:-/tmp}/kad-verify.XXXXXX")"
trap 'rm -f "$ACTUAL"' EXIT INT TERM

"$PSQL_BIN" "$DATABASE_URL" --no-psqlrc -At -F '|' -c "$SQL" >"$ACTUAL"

if ! diff -u "$MANIFEST" "$ACTUAL"; then
  echo "verify: row counts or checksums do not match the backup manifest" >&2
  exit 1
fi

echo "verify: ok ($(wc -l <"$MANIFEST" | tr -d ' ') tables)"
