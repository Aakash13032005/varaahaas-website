-- CRM 2/5: permissions, triggers and Row Level Security. Uses the existing is_admin() accounts.
begin;

create function public.salon_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_members where user_id = auth.uid() and active)
$$;

create function public.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_members where user_id = auth.uid() and active and role = 'owner')
$$;

-- True when the signed-in user holds ANY of the listed permissions.
create function public.has_perm(variadic p text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_members
    where user_id = auth.uid() and active and (role = 'owner' or permissions && p)
  )
$$;

create function public.my_branch() returns uuid
language sql stable security definer set search_path = '' as $$
  select branch_id from public.admin_members where user_id = auth.uid()
$$;

create function public.can_branch(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or public.my_branch() is null or b is null or b = public.my_branch()
$$;

create function public.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.employees where profile_id = auth.uid()
$$;

create function public.keep_one_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and old.active
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.active)
     and not exists (select 1 from public.admin_members where role = 'owner' and active and user_id <> old.user_id) then
    raise exception 'At least one active Super Admin is required';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger admin_members_keep_owner before update or delete on public.admin_members
  for each row execute function public.keep_one_owner();

create function public.set_default_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.branch_id := coalesce(new.branch_id, public.my_branch(),
    (select id from public.branches where is_active order by created_at limit 1));
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['customers','bookings','enquiries','feedbacks','products','expenses'] loop
    execute format('create trigger %I before insert on public.%I for each row execute function public.set_default_branch()', t || '_branch', t);
  end loop;
end $$;

create function public.guard_customer_deactivation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.is_active <> old.is_active and auth.uid() is not null and not public.has_perm('customers.delete') then
    raise exception 'You do not have permission to deactivate or restore customers';
  end if;
  return new;
end $$;
create trigger customers_guard before update on public.customers
  for each row execute function public.guard_customer_deactivation();

create function public.log_enquiry_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.status, new.notes, new.follow_up_date) is distinct from (old.status, old.notes, old.follow_up_date) then
    insert into public.enquiry_history (enquiry_id, status, notes, follow_up_date, changed_by)
    values (new.id, new.status, new.notes, new.follow_up_date,
      (select coalesce(nullif(full_name, ''), email) from public.admin_members where user_id = auth.uid()));
  end if;
  return new;
end $$;
create trigger enquiries_history after insert or update on public.enquiries
  for each row execute function public.log_enquiry_history();

-- Stock only ever changes through an inventory transaction.
create function public.apply_inventory_transaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.products
  set stock = stock + case when new.type in ('usage', 'sale') then -new.quantity else new.quantity end
  where id = new.product_id;
  return new;
end $$;
create trigger inventory_apply after insert on public.inventory_transactions
  for each row execute function public.apply_inventory_transaction();

create function public.guard_stock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.stock := 0;
  elsif new.stock <> old.stock and pg_trigger_depth() < 2 then
    raise exception 'Stock can only be changed with a stock entry';
  end if;
  return new;
end $$;
create trigger products_stock_guard before insert or update on public.products
  for each row execute function public.guard_stock();

-- Writes into the existing audit log.
create function public.write_audit_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'public_token' - 'logo' end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'public_token' - 'logo' end;
begin
  if tg_op = 'UPDATE' and o = n then return new; end if;
  insert into public.admin_audit_log (actor_user_id, actor_email, action, target_type, target_id, details)
  values (auth.uid(), (select email from public.admin_members where user_id = auth.uid()),
    lower(tg_op), tg_table_name,
    coalesce(n ->> 'id', n ->> 'employee_id', n ->> 'user_id', o ->> 'id', o ->> 'employee_id', o ->> 'user_id', n ->> 'day_of_week', o ->> 'day_of_week'),
    jsonb_strip_nulls(jsonb_build_object('old', o, 'new', n)));
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$
declare t text;
begin
  foreach t in array array['bookings','admin_members','customers','invoices','invoice_items','payments','services',
    'service_categories','employees','employee_private','expenses','branches','app_settings',
    'enquiries','vendors','products','inventory_transactions','feedbacks','business_hours','blocked_dates'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
  end loop;
end $$;

-- ---------- Row Level Security on the new tables ----------
do $$
declare t text;
begin
  foreach t in array array['branches','employees','employee_private','app_settings','service_categories','services',
    'customers','appointment_services','invoice_counters','invoices','invoice_items','payments','enquiries',
    'enquiry_history','feedbacks','vendors','products','inventory_transactions','expenses'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy read on public.branches for select to authenticated using (public.is_active_user());
create policy manage on public.branches for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- Admin accounts: the existing read policy stays; the Super Admin may also edit them.
create policy "Owners can update members" on public.admin_members for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

create policy read on public.employees for select to authenticated using (public.is_active_user());
create policy manage on public.employees for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy manage on public.employee_private for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy read on public.app_settings for select to authenticated using (public.is_active_user());
create policy manage on public.app_settings for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create policy read on public.service_categories for select to authenticated using (public.is_active_user());
create policy manage on public.service_categories for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy read on public.services for select to authenticated using (public.is_active_user());
create policy manage on public.services for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- Customers are one shared directory, so a phone number is never registered twice.
create policy read on public.customers for select to authenticated
  using (public.has_perm('customers','appointments','billing','enquiries','feedback','reports'));
create policy add on public.customers for insert to authenticated with check (public.has_perm('customers'));
create policy edit on public.customers for update to authenticated
  using (public.has_perm('customers')) with check (public.has_perm('customers'));
create policy remove on public.customers for delete to authenticated using (public.is_super_admin());

create policy read on public.appointment_services for select to authenticated
  using (exists (select 1 from public.bookings a where a.id = appointment_id));
create policy manage on public.appointment_services for all to authenticated
  using (public.has_perm('appointments') and exists (select 1 from public.bookings a where a.id = appointment_id))
  with check (public.has_perm('appointments') and exists (select 1 from public.bookings a where a.id = appointment_id));

-- Billing tables have no write policies at all: every change goes through the checked functions.
create policy read on public.invoices for select to authenticated
  using ((public.has_perm('billing','reports') or (public.is_active_user() and created_by = auth.uid()))
    and public.can_branch(branch_id));
create policy read on public.invoice_items for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy read on public.payments for select to authenticated
  using (exists (select 1 from public.invoices i where i.id = invoice_id));

create policy work on public.enquiries for select to authenticated
  using (public.has_perm('enquiries','reports') and public.can_branch(branch_id));
create policy add on public.enquiries for insert to authenticated
  with check (public.has_perm('enquiries') and public.can_branch(branch_id));
create policy edit on public.enquiries for update to authenticated
  using (public.has_perm('enquiries') and public.can_branch(branch_id))
  with check (public.has_perm('enquiries') and public.can_branch(branch_id));
create policy remove on public.enquiries for delete to authenticated using (public.is_super_admin());
create policy read on public.enquiry_history for select to authenticated
  using (exists (select 1 from public.enquiries e where e.id = enquiry_id));

create policy read on public.feedbacks for select to authenticated
  using (public.has_perm('feedback') and public.can_branch(branch_id));
create policy add on public.feedbacks for insert to authenticated
  with check (public.has_perm('feedback') and public.can_branch(branch_id));
create policy remove on public.feedbacks for delete to authenticated using (public.is_super_admin());

create policy read on public.vendors for select to authenticated using (public.has_perm('inventory'));
create policy add on public.vendors for insert to authenticated with check (public.has_perm('inventory'));
create policy edit on public.vendors for update to authenticated
  using (public.has_perm('inventory')) with check (public.has_perm('inventory'));

create policy read on public.products for select to authenticated
  using (public.has_perm('inventory') and public.can_branch(branch_id));
create policy add on public.products for insert to authenticated
  with check (public.has_perm('inventory') and public.can_branch(branch_id));
create policy edit on public.products for update to authenticated
  using (public.has_perm('inventory') and public.can_branch(branch_id))
  with check (public.has_perm('inventory') and public.can_branch(branch_id));
create policy read on public.inventory_transactions for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy add on public.inventory_transactions for insert to authenticated
  with check (public.has_perm('inventory') and exists (select 1 from public.products p where p.id = product_id));

create policy read on public.expenses for select to authenticated
  using (public.has_perm('expenses') and public.can_branch(branch_id));
create policy add on public.expenses for insert to authenticated
  with check (public.has_perm('expenses') and public.can_branch(branch_id));
create policy edit on public.expenses for update to authenticated
  using (public.has_perm('expenses') and public.can_branch(branch_id))
  with check (public.has_perm('expenses') and public.can_branch(branch_id));
create policy remove on public.expenses for delete to authenticated using (public.is_super_admin());


-- ---------- Bookings and availability: from "any admin" to permissions ----------
drop policy "Approved admins can view bookings" on public.bookings;
drop policy "Approved admins can update bookings" on public.bookings;
drop policy "Approved admins can delete bookings" on public.bookings;
create policy "Approved admins can view bookings" on public.bookings for select to authenticated
  using (public.has_perm('appointments','billing','reports','customers') and public.can_branch(branch_id));
create policy "Approved admins can add bookings" on public.bookings for insert to authenticated
  with check (public.has_perm('appointments') and public.can_branch(branch_id));
create policy "Approved admins can update bookings" on public.bookings for update to authenticated
  using (public.has_perm('appointments') and public.can_branch(branch_id))
  with check (public.has_perm('appointments') and public.can_branch(branch_id));
create policy "Approved admins can delete bookings" on public.bookings for delete to authenticated
  using (public.has_perm('appointments') and public.can_branch(branch_id));
drop policy "Approved admins can update business hours" on public.business_hours;
create policy "Approved admins can update business hours" on public.business_hours for update to authenticated
  using (public.has_perm('appointments')) with check (public.has_perm('appointments'));
drop policy "Approved admins can insert blocked dates" on public.blocked_dates;
create policy "Approved admins can insert blocked dates" on public.blocked_dates for insert to authenticated
  with check (public.has_perm('appointments'));
drop policy "Approved admins can delete blocked dates" on public.blocked_dates;
create policy "Approved admins can delete blocked dates" on public.blocked_dates for delete to authenticated
  using (public.has_perm('appointments'));

-- ---------- Grants. Only the new objects are touched, so public booking keeps its rights. ----------
do $$
declare t text;
begin
  foreach t in array array['branches','employees','employee_private','app_settings','service_categories','services',
    'customers','appointment_services','invoice_counters','invoices','invoice_items','payments','enquiries',
    'enquiry_history','feedbacks','vendors','products','inventory_transactions','expenses'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'invoice_counters' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
end $$;
grant insert, update, delete on public.branches, public.employees, public.employee_private,
  public.service_categories, public.services, public.customers, public.appointment_services,
  public.enquiries, public.feedbacks, public.vendors, public.products,
  public.inventory_transactions, public.expenses to authenticated;
grant update on public.app_settings, public.admin_members to authenticated;
grant insert on public.bookings to authenticated;
revoke all on sequence public.employee_code_seq, public.customer_code_seq from public, anon;
grant usage on sequence public.employee_code_seq, public.customer_code_seq to authenticated, service_role;
commit;
