-- VARAAHAAS STEP 2 DATABASE
-- Paste this entire file into:
-- Supabase Dashboard -> SQL Editor -> New query -> Run

create extension if not exists pgcrypto;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text,
  service text not null,
  appointment_date date not null,
  appointment_time time not null,
  notes text,
  status text not null default 'Pending',
  suggested_date date,
  suggested_time time,
  created_at timestamptz not null default now()
);

alter table public.bookings enable row level security;

-- Remove older policies if this SQL is re-run.
drop policy if exists "Anyone can create a booking" on public.bookings;
drop policy if exists "Authenticated admins can view bookings" on public.bookings;
drop policy if exists "Authenticated admins can update bookings" on public.bookings;
drop policy if exists "Authenticated admins can delete bookings" on public.bookings;

-- Customers do not need an account. They may only INSERT a booking.
create policy "Anyone can create a booking"
on public.bookings
for insert
to anon, authenticated
with check (
  status = 'Pending'
  and suggested_date is null
  and suggested_time is null
);

-- Only logged-in Supabase users can read booking details.
create policy "Authenticated admins can view bookings"
on public.bookings
for select
to authenticated
using (true);

-- Only logged-in users can accept/reject/reschedule.
create policy "Authenticated admins can update bookings"
on public.bookings
for update
to authenticated
using (true)
with check (true);

-- Only logged-in users can delete a booking.
create policy "Authenticated admins can delete bookings"
on public.bookings
for delete
to authenticated
using (true);

grant insert on table public.bookings to anon;
grant select, insert, update, delete on table public.bookings to authenticated;
