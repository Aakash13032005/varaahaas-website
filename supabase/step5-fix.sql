-- ============================================================
-- VARAAHAAS STEP 5 FIX
-- Fixes:
-- invalid input syntax for type uuid: "(uuid,uuid)"
--
-- This replaces ONLY create_booking_public().
-- It does NOT touch or delete existing bookings.
-- It does NOT depend on the older create_booking() return type.
-- ============================================================

create extension if not exists pgcrypto;

-- Make sure the Step 5 token column exists.
alter table public.bookings
add column if not exists public_token uuid;

update public.bookings
set public_token = gen_random_uuid()
where public_token is null;

alter table public.bookings
alter column public_token set default gen_random_uuid();

alter table public.bookings
alter column public_token set not null;

create unique index if not exists bookings_public_token_key
on public.bookings(public_token);

-- Remove only the Step 5 wrapper if it already exists.
drop function if exists public.create_booking_public(
  text,
  text,
  text,
  text,
  date,
  time without time zone,
  text
);

-- Create the booking DIRECTLY.
-- This keeps Step 4's availability and double-booking protections,
-- but avoids calling any older create_booking() function.
create function public.create_booking_public(
  p_name text,
  p_phone text,
  p_email text,
  p_service text,
  p_date date,
  p_time time without time zone,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking_id uuid;
  v_token uuid;
  v_hours public.business_hours%rowtype;
  v_dow integer;
  v_slot_minutes integer;
  v_open_minutes integer;
  v_requested_minutes integer;
begin
  -- Basic validation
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

  -- Read business hours for the selected day.
  v_dow := extract(dow from p_date)::integer;

  select *
  into v_hours
  from public.business_hours
  where day_of_week = v_dow;

  if not found or not v_hours.is_open then
    raise exception 'The salon is closed on this day';
  end if;

  -- Respect admin-blocked dates.
  if exists (
    select 1
    from public.blocked_dates
    where blocked_date = p_date
  ) then
    raise exception 'This date is unavailable';
  end if;

  -- Validate requested time against opening hours.
  if p_time < v_hours.open_time or p_time >= v_hours.close_time then
    raise exception 'Please choose a time within business hours';
  end if;

  -- Ensure the time matches the configured slot interval.
  v_slot_minutes := v_hours.slot_minutes;

  v_open_minutes :=
    extract(hour from v_hours.open_time)::integer * 60
    + extract(minute from v_hours.open_time)::integer;

  v_requested_minutes :=
    extract(hour from p_time)::integer * 60
    + extract(minute from p_time)::integer;

  if mod(v_requested_minutes - v_open_minutes, v_slot_minutes) <> 0 then
    raise exception 'Please choose one of the available appointment slots';
  end if;

  -- Lock this specific date/time while checking and inserting.
  -- This prevents two customers from booking the same slot simultaneously.
  perform pg_advisory_xact_lock(
    hashtext(p_date::text || '|' || p_time::text)
  );

  if exists (
    select 1
    from public.bookings b
    where b.status not in ('Rejected', 'Cancelled')
      and (
        (
          b.appointment_date = p_date
          and b.appointment_time = p_time
        )
        or
        (
          b.suggested_date = p_date
          and b.suggested_time = p_time
          and b.status = 'New Slot Suggested'
        )
      )
  ) then
    raise exception 'That slot was just booked. Please choose another time';
  end if;

  -- Create the private customer status token.
  v_token := gen_random_uuid();

  -- Insert booking.
  insert into public.bookings (
    name,
    phone,
    email,
    service,
    appointment_date,
    appointment_time,
    notes,
    status,
    public_token
  )
  values (
    btrim(p_name),
    btrim(p_phone),
    nullif(btrim(coalesce(p_email, '')), ''),
    btrim(p_service),
    p_date,
    p_time,
    nullif(btrim(coalesce(p_notes, '')), ''),
    'Pending',
    v_token
  )
  returning id into v_booking_id;

  -- Return both values to the website as JSON.
  return jsonb_build_object(
    'booking_id', v_booking_id,
    'public_token', v_token
  );
end;
$$;

grant execute on function public.create_booking_public(
  text,
  text,
  text,
  text,
  date,
  time without time zone,
  text
) to anon, authenticated;

-- Refresh Supabase/PostgREST function cache.
notify pgrst, 'reload schema';
