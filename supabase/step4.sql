-- ============================================================
-- VARAAHAAS STEP 4 MIGRATION
-- Working hours + blocked dates + safe available slots
-- + race-safe double-booking prevention.
--
-- Run this ONCE in Supabase Dashboard -> SQL Editor -> New query.
-- Safe to re-run: objects are created/replaced defensively.
-- ============================================================

create extension if not exists pgcrypto;

-- 0 = Sunday, 1 = Monday ... 6 = Saturday
create table if not exists public.business_hours (
  day_of_week smallint primary key check (day_of_week between 0 and 6),
  is_open boolean not null default true,
  open_time time not null default '10:00',
  close_time time not null default '20:00',
  slot_minutes integer not null default 30 check (slot_minutes between 15 and 240)
);

insert into public.business_hours (day_of_week, is_open, open_time, close_time, slot_minutes)
values
  (0, false, '10:00', '20:00', 30),
  (1, true,  '10:00', '20:00', 30),
  (2, true,  '10:00', '20:00', 30),
  (3, true,  '10:00', '20:00', 30),
  (4, true,  '10:00', '20:00', 30),
  (5, true,  '10:00', '20:00', 30),
  (6, true,  '10:00', '20:00', 30)
on conflict (day_of_week) do nothing;

create table if not exists public.blocked_dates (
  id uuid primary key default gen_random_uuid(),
  blocked_date date not null unique,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.business_hours enable row level security;
alter table public.blocked_dates enable row level security;

-- Public may read opening hours. Only authenticated staff may edit them.
drop policy if exists "Public can view business hours" on public.business_hours;
create policy "Public can view business hours"
on public.business_hours
for select
to anon, authenticated
using (true);

drop policy if exists "Admins can update business hours" on public.business_hours;
create policy "Admins can update business hours"
on public.business_hours
for update
to authenticated
using (true)
with check (true);

-- Blocked dates are staff-managed. Public slot RPC sees them without exposing table rows.
drop policy if exists "Admins can view blocked dates" on public.blocked_dates;
create policy "Admins can view blocked dates"
on public.blocked_dates
for select
to authenticated
using (true);

drop policy if exists "Admins can insert blocked dates" on public.blocked_dates;
create policy "Admins can insert blocked dates"
on public.blocked_dates
for insert
to authenticated
with check (true);

drop policy if exists "Admins can delete blocked dates" on public.blocked_dates;
create policy "Admins can delete blocked dates"
on public.blocked_dates
for delete
to authenticated
using (true);

grant select on public.business_hours to anon, authenticated;
grant update on public.business_hours to authenticated;
grant select, insert, delete on public.blocked_dates to authenticated;

-- Return available appointment slots without exposing customer bookings.
create or replace function public.get_available_slots(p_date date)
returns table(slot_time time)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours public.business_hours%rowtype;
  v_dow integer;
begin
  if p_date is null or p_date < current_date then
    return;
  end if;

  v_dow := extract(dow from p_date)::integer;

  select * into v_hours
  from public.business_hours
  where day_of_week = v_dow;

  if not found or not v_hours.is_open then
    return;
  end if;

  if exists (
    select 1 from public.blocked_dates bd where bd.blocked_date = p_date
  ) then
    return;
  end if;

  return query
  select gs::time
  from generate_series(
    p_date::timestamp + v_hours.open_time,
    p_date::timestamp + v_hours.close_time - make_interval(mins => v_hours.slot_minutes),
    make_interval(mins => v_hours.slot_minutes)
  ) gs
  where not exists (
    select 1
    from public.bookings b
    where b.status not in ('Rejected', 'Cancelled')
      and (
        (b.appointment_date = p_date and b.appointment_time = gs::time)
        or
        (b.suggested_date = p_date and b.suggested_time = gs::time and b.status = 'New Slot Suggested')
      )
  )
  order by gs;
end;
$$;

grant execute on function public.get_available_slots(date) to anon, authenticated;

-- Customer booking creation with a transaction lock to prevent simultaneous double booking.
create or replace function public.create_booking(
  p_name text,
  p_phone text,
  p_email text,
  p_service text,
  p_date date,
  p_time time,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_hours public.business_hours%rowtype;
  v_dow integer;
  v_minutes integer;
  v_open_minutes integer;
  v_requested_minutes integer;
begin
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Name is required';
  end if;
  if p_phone is null or btrim(p_phone) = '' then
    raise exception 'Phone number is required';
  end if;
  if p_service is null or btrim(p_service) = '' then
    raise exception 'Service is required';
  end if;
  if p_date is null or p_time is null then
    raise exception 'Date and time are required';
  end if;
  if p_date < current_date then
    raise exception 'Please choose a future date';
  end if;

  v_dow := extract(dow from p_date)::integer;
  select * into v_hours from public.business_hours where day_of_week = v_dow;

  if not found or not v_hours.is_open then
    raise exception 'The salon is closed on this day';
  end if;

  if exists (select 1 from public.blocked_dates where blocked_date = p_date) then
    raise exception 'This date is unavailable';
  end if;

  if p_time < v_hours.open_time or p_time >= v_hours.close_time then
    raise exception 'Please choose a time within business hours';
  end if;

  v_minutes := v_hours.slot_minutes;
  v_open_minutes := extract(hour from v_hours.open_time)::integer * 60 + extract(minute from v_hours.open_time)::integer;
  v_requested_minutes := extract(hour from p_time)::integer * 60 + extract(minute from p_time)::integer;

  if mod(v_requested_minutes - v_open_minutes, v_minutes) <> 0 then
    raise exception 'Please choose one of the available appointment slots';
  end if;

  -- Serializes competing requests for the same date/time.
  perform pg_advisory_xact_lock(hashtext(p_date::text || '|' || p_time::text));

  if exists (
    select 1 from public.bookings b
    where b.status not in ('Rejected', 'Cancelled')
      and (
        (b.appointment_date = p_date and b.appointment_time = p_time)
        or
        (b.suggested_date = p_date and b.suggested_time = p_time and b.status = 'New Slot Suggested')
      )
  ) then
    raise exception 'That slot was just booked. Please choose another time';
  end if;

  insert into public.bookings (
    name, phone, email, service,
    appointment_date, appointment_time, notes, status
  ) values (
    btrim(p_name), btrim(p_phone), nullif(btrim(coalesce(p_email, '')), ''), btrim(p_service),
    p_date, p_time, nullif(btrim(coalesce(p_notes, '')), ''), 'Pending'
  ) returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.create_booking(text,text,text,text,date,time,text) to anon, authenticated;

-- Admin-safe rescheduling. The suggested slot is also protected from conflicts.
create or replace function public.admin_suggest_booking_slot(
  p_booking_id uuid,
  p_date date,
  p_time time
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours public.business_hours%rowtype;
  v_dow integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_date < current_date then
    raise exception 'Please choose a future date';
  end if;

  v_dow := extract(dow from p_date)::integer;
  select * into v_hours from public.business_hours where day_of_week = v_dow;

  if not found or not v_hours.is_open then
    raise exception 'The salon is closed on this day';
  end if;

  if exists (select 1 from public.blocked_dates where blocked_date = p_date) then
    raise exception 'This date is blocked';
  end if;

  if p_time < v_hours.open_time or p_time >= v_hours.close_time then
    raise exception 'Suggested time is outside business hours';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_date::text || '|' || p_time::text));

  if exists (
    select 1 from public.bookings b
    where b.id <> p_booking_id
      and b.status not in ('Rejected', 'Cancelled')
      and (
        (b.appointment_date = p_date and b.appointment_time = p_time)
        or
        (b.suggested_date = p_date and b.suggested_time = p_time and b.status = 'New Slot Suggested')
      )
  ) then
    raise exception 'That slot is already reserved';
  end if;

  update public.bookings
  set status = 'New Slot Suggested',
      suggested_date = p_date,
      suggested_time = p_time
  where id = p_booking_id;

  if not found then
    raise exception 'Booking not found';
  end if;
end;
$$;

grant execute on function public.admin_suggest_booking_slot(uuid,date,time) to authenticated;
