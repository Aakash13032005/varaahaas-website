# CRM release, 2026-12-29

## Released

- Database: the direct booking insert hole is closed (`supabase/hotfix-booking-insert.sql`), and
  `supabase/crm/001` to `005` are applied. Do not run them again.
- Vercel: `SUPABASE_SERVICE_ROLE_KEY` added for Production only. Preview deployments do not have it.
- Code: CRM and light-purple design are live from `main`.
- Restore point: tag `backup/pre-crm-2026-12-29` (the version before the CRM).

## Done after release

- Supabase sign-in addresses set to the live site, so password reset links open it. Public sign-ups are off
  (staff logins are created under User Management).
- Customers from already accepted bookings added with `supabase/crm-backfill-customers.sql`.

## Still to do by the owner

1. Sign in with the existing password and check the admin panel.
2. Test "Forgot password". Supabase's built-in email service only delivers to members of the Supabase
   organisation; set up custom SMTP if the email does not arrive.
3. Services: all 47 have the default 30 minutes, and 16 have "onwards" or two prices on the website
   where the CRM holds the lower one. Confirm both.
4. Staff / Employees: add your people. Each one with **Takes appointments** ticked adds one bookable
   place per time slot. With none entered, it stays at one booking per slot.
5. User Management: existing `staff` accounts have **Appointments only** until you tick more.
6. Settings: add the phone number, email and tax details.

## If something goes wrong

In Vercel, redeploy the previous production deployment. The added tables and columns can stay;
the old code ignores them.

## Testing locally

Needs Docker. Uses a throwaway local database, never the live one.

    sh tests/local/preview.sh        # website with demo data on http://localhost:3200
    sh tests/local/setup.sh          # fresh database before each test file
    node --env-file=.env.local tests/public.e2e.mjs
    node --env-file=.env.local tests/admin.e2e.mjs
    node --env-file=.env.local tests/actions.e2e.mjs   # with preview.sh running
