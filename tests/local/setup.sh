#!/bin/sh
# Builds a throwaway LOCAL database from the project's SQL files. Never touches production.
# Usage: sh tests/local/setup.sh
set -e
cd "$(dirname "$0")/../.."
npx supabase start >/dev/null 2>&1 || true
npx supabase db reset >/dev/null 2>&1
env_file="$(mktemp)"; npx supabase status -o env 2>/dev/null > "$env_file"
get() { grep "^$1=" "$env_file" | cut -d= -f2- | tr -d '"'; }
URL="$(get API_URL)"; ANON="$(get ANON_KEY)"; SERVICE="$(get SERVICE_ROLE_KEY)"; rm "$env_file"
case "$URL" in http://127.0.0.1*|http://localhost*) ;; *) echo "Not a local database: $URL"; exit 1;; esac
cat > .env.local <<ENV
NEXT_PUBLIC_SUPABASE_URL=$URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$ANON
SUPABASE_SERVICE_ROLE_KEY=$SERVICE
NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER=910000000000
NEXT_PUBLIC_WHATSAPP_COUNTRY_CODE=91
ENV
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "apikey: $SERVICE" -H "Authorization: Bearer $SERVICE" "$URL/auth/v1/admin/users")
  [ "$code" = 200 ] && break; sleep 2
done
# The existing owner account that step9.sql expects. Local test password only.
curl -sf -o /dev/null -X POST "$URL/auth/v1/admin/users" -H "apikey: $SERVICE" -H "Authorization: Bearer $SERVICE" \
  -H 'Content-Type: application/json' -d '{"email":"varaahas@gmail.com","password":"Local-Test-2026","email_confirm":true}'
DB="supabase_db_$(sed -n 's/^  "project_id": "\([^"]*\)".*/\1/p' supabase/config.jsonc | head -1)"
run() { docker exec -i "$DB" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 < "$1" >/dev/null; echo "applied $1"; }
# The order in which the live database was built, then anything new.
for f in schema step4 step5 step5-fix step9 step10; do run "supabase/$f.sql"; done
[ -f supabase/hotfix-booking-insert.sql ] && run supabase/hotfix-booking-insert.sql
for f in supabase/crm/*.sql; do [ -f "$f" ] && run "$f"; done
docker exec "$DB" psql -U postgres -qc "notify pgrst, 'reload schema'" >/dev/null
