-- SECURITY FIX: close direct inserts into bookings.
-- The website books through create_booking_public(), which checks opening hours, blocked
-- dates and free slots. This removes the old rule that let anyone skip those checks.
-- Changes permissions only. No rows are read, changed or deleted. Safe to run twice.
drop policy if exists "Anyone can create a booking" on public.bookings;
revoke insert on public.bookings from anon, authenticated;
notify pgrst, 'reload schema';

-- Verify: this should return no rows.
select policyname, roles from pg_policies
where schemaname = 'public' and tablename = 'bookings' and cmd in ('INSERT', 'ALL');
