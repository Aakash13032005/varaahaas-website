-- ============================================================
-- VARAAHAAS STEP 9 — MULTI-ADMIN + OWNER/STAFF ROLES
--
-- IMPORTANT:
-- Your current owner email is set below as: varaahas@gmail.com
-- If your actual main admin email is different, change ONLY that email
-- before you run this SQL.
-- ============================================================

create table if not exists public.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

alter table public.admin_members enable row level security;

-- Helper: is current user an approved active admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_members m
    where m.user_id = auth.uid()
      and m.active = true
  );
$$;

-- Helper: is current user an active owner?
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_members m
    where m.user_id = auth.uid()
      and m.active = true
      and m.role = 'owner'
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_owner() from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_owner() to authenticated;

-- Bootstrap your EXISTING admin as OWNER.
do $$
declare
  v_user_id uuid;
  v_email text := 'varaahas@gmail.com';
begin
  select id into v_user_id
  from auth.users
  where lower(email) = lower(v_email)
  limit 1;

  if v_user_id is null then
    raise exception 'Owner user % was not found in Authentication -> Users. Change v_email in step9.sql to your real admin email.', v_email;
  end if;

  insert into public.admin_members(user_id, email, role, active, created_by)
  values (v_user_id, v_email, 'owner', true, v_user_id)
  on conflict (user_id) do update
  set email = excluded.email,
      role = 'owner',
      active = true;
end $$;

-- Admin members: an admin can read their own membership;
-- owners can read the full team.
drop policy if exists "Admins can read own membership" on public.admin_members;
create policy "Admins can read own membership"
on public.admin_members
for select
to authenticated
using (user_id = auth.uid() or public.is_owner());

-- No direct browser writes to admin_members. Owner actions use RPCs below.

-- ============================================================
-- LOCK DOWN EXISTING BUSINESS TABLES TO APPROVED ADMINS
-- ============================================================

-- BOOKINGS
-- Remove the old policies that allowed every authenticated Supabase user.
drop policy if exists "Authenticated admins can view bookings" on public.bookings;
drop policy if exists "Authenticated admins can update bookings" on public.bookings;
drop policy if exists "Authenticated admins can delete bookings" on public.bookings;
drop policy if exists "Approved admins can view bookings" on public.bookings;
drop policy if exists "Approved admins can update bookings" on public.bookings;
drop policy if exists "Approved admins can delete bookings" on public.bookings;

create policy "Approved admins can view bookings"
on public.bookings
for select
to authenticated
using (public.is_admin());

create policy "Approved admins can update bookings"
on public.bookings
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Approved admins can delete bookings"
on public.bookings
for delete
to authenticated
using (public.is_admin());

-- BUSINESS HOURS
drop policy if exists "Admins can update business hours" on public.business_hours;
drop policy if exists "Approved admins can update business hours" on public.business_hours;
create policy "Approved admins can update business hours"
on public.business_hours
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- BLOCKED DATES
drop policy if exists "Admins can view blocked dates" on public.blocked_dates;
drop policy if exists "Admins can insert blocked dates" on public.blocked_dates;
drop policy if exists "Admins can delete blocked dates" on public.blocked_dates;
drop policy if exists "Approved admins can view blocked dates" on public.blocked_dates;
drop policy if exists "Approved admins can insert blocked dates" on public.blocked_dates;
drop policy if exists "Approved admins can delete blocked dates" on public.blocked_dates;

create policy "Approved admins can view blocked dates"
on public.blocked_dates
for select
to authenticated
using (public.is_admin());

create policy "Approved admins can insert blocked dates"
on public.blocked_dates
for insert
to authenticated
with check (public.is_admin());

create policy "Approved admins can delete blocked dates"
on public.blocked_dates
for delete
to authenticated
using (public.is_admin());

-- ============================================================
-- OWNER TEAM MANAGEMENT RPCs
-- The second admin must first exist in Supabase Authentication -> Users.
-- Then the owner can approve that email from the website.
-- ============================================================

create or replace function public.owner_add_admin(
  p_email text,
  p_role text default 'staff'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid;
  v_email text;
begin
  if not public.is_owner() then
    raise exception 'Owner access required';
  end if;

  if lower(p_role) not in ('owner', 'staff') then
    raise exception 'Role must be owner or staff';
  end if;

  select id, email into v_user_id, v_email
  from auth.users
  where lower(email) = lower(btrim(p_email))
  limit 1;

  if v_user_id is null then
    raise exception 'No Supabase Authentication user exists with this email. Create the user first in Authentication -> Users.';
  end if;

  insert into public.admin_members(user_id, email, role, active, created_by)
  values (v_user_id, v_email, lower(p_role), true, auth.uid())
  on conflict (user_id) do update
  set email = excluded.email,
      role = excluded.role,
      active = true;

  return jsonb_build_object('ok', true, 'email', v_email, 'role', lower(p_role));
end;
$$;

create or replace function public.owner_set_admin_active(
  p_user_id uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_active_owner_count integer;
begin
  if not public.is_owner() then
    raise exception 'Owner access required';
  end if;

  select role into v_role from public.admin_members where user_id = p_user_id;
  if not found then raise exception 'Admin member not found'; end if;

  if p_active = false and v_role = 'owner' then
    select count(*) into v_active_owner_count
    from public.admin_members
    where role = 'owner' and active = true;

    if v_active_owner_count <= 1 then
      raise exception 'You cannot deactivate the last active owner';
    end if;
  end if;

  update public.admin_members
  set active = p_active
  where user_id = p_user_id;
end;
$$;

create or replace function public.owner_change_admin_role(
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_role text;
  v_owner_count integer;
begin
  if not public.is_owner() then
    raise exception 'Owner access required';
  end if;

  if lower(p_role) not in ('owner', 'staff') then
    raise exception 'Role must be owner or staff';
  end if;

  select role into v_old_role from public.admin_members where user_id = p_user_id;
  if not found then raise exception 'Admin member not found'; end if;

  if v_old_role = 'owner' and lower(p_role) = 'staff' then
    select count(*) into v_owner_count
    from public.admin_members
    where role = 'owner' and active = true;

    if v_owner_count <= 1 then
      raise exception 'You cannot demote the last active owner';
    end if;
  end if;

  update public.admin_members
  set role = lower(p_role)
  where user_id = p_user_id;
end;
$$;

create or replace function public.owner_remove_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_owner_count integer;
begin
  if not public.is_owner() then
    raise exception 'Owner access required';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'You cannot remove your own owner access here';
  end if;

  select role into v_role from public.admin_members where user_id = p_user_id;
  if not found then raise exception 'Admin member not found'; end if;

  if v_role = 'owner' then
    select count(*) into v_owner_count
    from public.admin_members
    where role = 'owner' and active = true;

    if v_owner_count <= 1 then
      raise exception 'You cannot remove the last active owner';
    end if;
  end if;

  delete from public.admin_members where user_id = p_user_id;
end;
$$;

revoke all on function public.owner_add_admin(text,text) from public;
revoke all on function public.owner_set_admin_active(uuid,boolean) from public;
revoke all on function public.owner_change_admin_role(uuid,text) from public;
revoke all on function public.owner_remove_admin(uuid) from public;

grant execute on function public.owner_add_admin(text,text) to authenticated;
grant execute on function public.owner_set_admin_active(uuid,boolean) to authenticated;
grant execute on function public.owner_change_admin_role(uuid,text) to authenticated;
grant execute on function public.owner_remove_admin(uuid) to authenticated;

-- ============================================================
-- REPLACE ADMIN RESCHEDULE RPC SECURITY CHECK
-- ============================================================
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
  if not public.is_admin() then
    raise exception 'Approved admin access required';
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

  if not found then raise exception 'Booking not found'; end if;
end;
$$;

grant execute on function public.admin_suggest_booking_slot(uuid,date,time) to authenticated;

notify pgrst, 'reload schema';
