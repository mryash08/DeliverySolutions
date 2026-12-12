#!/usr/bin/env bash
# Runs the end-to-end database workflow test against the local Supabase stack.
# Usage: npm run test:db            (uses the local stack started by `supabase start`)
#        DB_URL=postgres://... npm run test:db
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
cd "$(dirname "$0")/.."
psql "$DB_URL" -X -q -o /dev/null -v ON_ERROR_STOP=1 -f supabase/tests/workflow_test.sql 2>&1 \
  | sed -e 's/^psql:[^ ]* //' -e 's/^NOTICE:  //'
