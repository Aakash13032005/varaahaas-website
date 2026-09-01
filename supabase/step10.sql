-- ============================================================
-- VARAAHAAS STEP 10
-- ADMIN SECURITY + AUDIT LOG
-- ============================================================

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_log enable row level security;

drop policy if exists "Owners can view audit log" on public.admin_audit_log;

create policy "Owners can view audit log"
on public.admin_audit_log
for select
to authenticated
using (public.is_owner());

-- Browser cannot directly insert audit rows.
-- Inserts happen through the security definer RPC below.

create or replace function public.log_admin_action(
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if not public.is_admin() then
    raise exception 'Approved admin access required';
  end if;

  select email into v_email
  from auth.users
  where id = auth.uid();

  insert into public.admin_audit_log(
    actor_user_id,
    actor_email,
    action,
    target_type,
    target_id,
    details
  )
  values (
    auth.uid(),
    v_email,
    p_action,
    p_target_type,
    p_target_id,
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_admin_action(text,text,text,jsonb) from public;
grant execute on function public.log_admin_action(text,text,text,jsonb) to authenticated;

-- ------------------------------------------------------------
-- Strengthen admin membership helper:
-- active approved members only.
-- ------------------------------------------------------------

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
      and m.role in ('owner', 'staff')
  );
$$;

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

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_owner() to authenticated;

notify pgrst, 'reload schema';
