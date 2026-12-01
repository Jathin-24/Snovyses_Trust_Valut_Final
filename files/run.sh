#!/usr/bin/env bash
# Runs the database tests against a THROWAWAY local PostgreSQL database.
# Needs psql and a local server you can connect to (set PGHOST/PGUSER/PGPASSWORD as usual).
# It creates database trustvault_test, builds it from db/setup_all.sql, runs every db/tests/[1-9]*.sql, and drops it.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=trustvault_test
PSQL="psql -X -q -v ON_ERROR_STOP=1"
$PSQL -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" >/dev/null
trap '$PSQL -d postgres -c "DROP DATABASE IF EXISTS $DB" >/dev/null' EXIT
$PSQL -d $DB -f db/tests/00_stub.sql >/dev/null
$PSQL -d $DB -f db/setup_all.sql >/dev/null
for f in db/tests/[1-9]*.sql; do
  echo "== $f"
  $PSQL -d $DB -f "$f" 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  /   /p; s/^psql:.*ERROR:/   FAIL: /p; s/^ERROR:/   FAIL: /p'
  # psql -q hides notices on some versions; run again unquiet if nothing printed is not needed: failures exit non-zero.
done
echo "ALL DATABASE TESTS PASSED"
