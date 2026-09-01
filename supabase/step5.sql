-- ============================================================
-- VARAAHAAS STEP 5 MIGRATION
-- Customer private booking-status link
-- + accept / decline suggested reschedule
--
-- IMPORTANT:
-- This does NOT redefine public.create_booking().
-- It creates a NEW wrapper named public.create_booking_public()
-- to avoid PostgreSQL return-type conflicts.
-- ============================================================

create extension if not exists pgcrypto;

-- Give every booking an unguessable private public-status token.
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

-- ------------------------------------------------------------
-- Create a booking using the already-working Step 4 function,
-- then return the private status token.
-- ------------------------------------------------------------
drop function if exists public.create_booking_public(
  text, text, text, text, date, time without time zone, text
);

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
begin
  -- Reuse Step 4's race-safe booking logic.
  v_booking_id := public.create_booking(
    p_name,
    p_phone,
    p_email,
    p_service,
    p_date,
    p_time,
    p_notes
  );

  select b.public_token
  into v_token
  from public.bookings b
  where b.id = v_booking_id;

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'public_token', v_token
  );
end;
$$;

grant execute on function public.create_booking_public(
  text, text, text, text, date, time without time zone, text
) to anon, authenticated;

-- ------------------------------------------------------------
-- Private customer status lookup.
-- It returns only appointment/status information.
-- It does NOT expose the entire bookings table.
-- ------------------------------------------------------------
drop function if exists public.get_booking_status(uuid);

create function public.get_booking_status(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings%rowtype;
begin
  select *
  into v_booking
  from public.bookings
  where public_token = p_token;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'name', v_booking.name,
    'service', v_booking.service,
    'status', v_booking.status,
    'appointment_date', v_booking.appointment_date,
    'appointment_time', v_booking.appointment_time,
    'suggested_date', v_booking.suggested_date,
    'suggested_time', v_booking.suggested_time,
    'created_at', v_booking.created_at
  );
end;
$$;

grant execute on function public.get_booking_status(uuid)
to anon, authenticated;

-- ------------------------------------------------------------
-- Customer responds to a suggested slot.
--
-- accept:
--   suggested slot becomes the confirmed appointment
--   old requested slot is released
--
-- decline:
--   suggestion is cleared
--   booking returns to Pending so admin can suggest again
-- ------------------------------------------------------------
drop function if exists public.respond_to_suggested_slot(uuid, text);

create function public.respond_to_suggested_slot(
  p_token uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings%rowtype;
begin
  select *
  into v_booking
  from public.bookings
  where public_token = p_token
  for update;

  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.status <> 'New Slot Suggested'
     or v_booking.suggested_date is null
     or v_booking.suggested_time is null then
    raise exception 'There is no new slot waiting for your response';
  end if;

  if lower(p_action) = 'accept' then
    -- Lock the suggested date/time again while converting it
    -- from "suggested" into the confirmed appointment.
    perform pg_advisory_xact_lock(
      hashtext(v_booking.suggested_date::text || '|' || v_booking.suggested_time::text)
    );

    if exists (
      select 1
      from public.bookings b
      where b.id <> v_booking.id
        and b.status not in ('Rejected', 'Cancelled')
        and (
          (
            b.appointment_date = v_booking.suggested_date
            and b.appointment_time = v_booking.suggested_time
          )
          or
          (
            b.suggested_date = v_booking.suggested_date
            and b.suggested_time = v_booking.suggested_time
            and b.status = 'New Slot Suggested'
          )
        )
    ) then
      raise exception 'That suggested slot is no longer available. Please contact the salon.';
    end if;

    update public.bookings
    set appointment_date = suggested_date,
        appointment_time = suggested_time,
        suggested_date = null,
        suggested_time = null,
        status = 'Accepted'
    where id = v_booking.id;

    return jsonb_build_object(
      'ok', true,
      'status', 'Accepted',
      'message', 'Your new appointment time is confirmed.'
    );

  elsif lower(p_action) = 'decline' then
    update public.bookings
    set suggested_date = null,
        suggested_time = null,
        status = 'Pending'
    where id = v_booking.id;

    return jsonb_build_object(
      'ok', true,
      'status', 'Pending',
      'message', 'You declined the suggested slot. The salon can suggest another time.'
    );

  else
    raise exception 'Action must be accept or decline';
  end if;
end;
$$;

grant execute on function public.respond_to_suggested_slot(uuid, text)
to anon, authenticated;
