#!/bin/sh
# Local preview with demo data. Uses a throwaway database on this computer only.
# Usage: sh tests/local/preview.sh      (needs Docker running; Ctrl+C stops the website)
set -e
cd "$(dirname "$0")/../.."
sh tests/local/setup.sh
DB="supabase_db_$(sed -n 's/^  "project_id": "\([^"]*\)".*/\1/p' supabase/config.jsonc | head -1)"
docker exec -i "$DB" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 < tests/local/demo.sql >/dev/null
echo "demo data added"
# A second, limited login to see what staff see.
get() { sed -n "s/^$1=//p" .env.local; }
KEY="$(get SUPABASE_SERVICE_ROLE_KEY)"; URL="$(get NEXT_PUBLIC_SUPABASE_URL)"
ID="$(curl -sf -X POST "$URL/auth/v1/admin/users" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' \
  -d '{"email":"reception@example.test","password":"Local-Test-2026","email_confirm":true}' | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -1)"
docker exec "$DB" psql -U postgres -qc "insert into public.admin_members (user_id, email, role, active, full_name, permissions) values ('$ID', 'reception@example.test', 'staff', true, 'Demo Reception', '{appointments,customers,billing,enquiries}')"
npm run build
exec npm start -- -p 3200
