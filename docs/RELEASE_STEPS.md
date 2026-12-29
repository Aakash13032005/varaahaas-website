# Releasing the CRM upgrade

Do these in order. Nothing here deletes existing data.

## A. Security fix (independent, do it first)

1. Supabase → SQL Editor: run `supabase/hotfix-booking-insert.sql`. It only removes permissions.
   The last query must return no rows that allow `anon` to insert.
2. Merge the branch `hotfix/security` into `main`. Vercel deploys it.
3. On the live site, make one test booking, then delete it in the admin page.

## B. Before the CRM

1. Run `docs/inspect-live-database.sql` in the SQL Editor and keep the output. The CRM SQL was written
   from the SQL files in this repository; compare it with the live database before going further.
2. Take a database backup (Supabase → Database → Backups, or `pg_dump`).
3. Vercel → Settings → Environment Variables: add `SUPABASE_SERVICE_ROLE_KEY` (Production and Preview).
   Never give it a name starting with `NEXT_PUBLIC_`.
4. Check which database Vercel **Preview** deployments use. If it is the live one, anything done in a
   preview changes live data.
5. Supabase → Authentication → URL Configuration: add `https://YOUR-DOMAIN/admin/reset-password`
   to the redirect URLs.

## C. Database, then code

1. SQL Editor: run `supabase/crm/001` to `005`, one at a time, in order. Each file either applies
   completely or not at all. Stop if one reports an error.
   The currently deployed website and admin page keep working on the upgraded database.
2. Merge `feature/crm-upgrade` into `main`.

## D. Right after deployment

- Admins sign in once more, with their existing passwords.
- Existing `staff` accounts can use **Appointments only** until you tick more permissions under User Management.
- Services: 47 were copied from the website and are marked **Check price**. Confirm each price and duration.
- Staff / Employees: add your people. Every employee with **Takes appointments** ticked adds one bookable
  place per time slot on the website. Untick it for reception or other non-service staff.
  With no employees entered, it stays at one booking per slot, as today.
- Settings: add the phone number, email, tax details.

## If something goes wrong

Redeploy the previous Vercel deployment. The added tables and columns can stay; the old code ignores them.

## Testing locally

Needs Docker. Uses a throwaway local database, never the live one.

    sh tests/local/setup.sh && npm run build && npm start -- -p 3200
    node --env-file=.env.local tests/public.e2e.mjs
    sh tests/local/setup.sh   # fresh database again
    node --env-file=.env.local tests/admin.e2e.mjs
