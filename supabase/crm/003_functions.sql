-- CRM 3/5: billing, appointment, dashboard and employee-aware availability functions.
begin;

-- ---------- Availability: one booking per free employee ----------
-- Bookings in these states hold their time. Rejected, Cancelled, No Show and
-- Reschedule Declined (set by the live customer_respond_to_suggested_slot) free it.
create function public.main_branch() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.branches where is_active order by created_at limit 1
$$;

create function public.slot_length(p_date date) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select slot_minutes from public.business_hours where day_of_week = extract(dow from p_date)), 30)
$$;

-- How many customers can be served at once. With no employees entered yet it is 1, as before.
create function public.booking_capacity(p_branch uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(count(*)::int, 1) from public.employees
  where is_active and takes_appointments and (branch_id is null or branch_id = p_branch)
$$;

create function public.slot_has_room(p_date date, p_time time, p_minutes int, p_exclude uuid, p_branch uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  with wanted as (select p_date + p_time as s, p_date + p_time + make_interval(mins => p_minutes) as e),
  held as (
    select b.id, x.d + x.t as s,
      x.d + x.t + make_interval(mins => coalesce(b.duration_minutes, public.slot_length(x.d))) as e
    from public.bookings b
    cross join lateral (values
      (b.appointment_date, b.appointment_time),
      (case when b.status = 'New Slot Suggested' then b.suggested_date end, b.suggested_time)
    ) as x(d, t)
    where x.d = p_date and b.status not in ('Rejected', 'Cancelled', 'No Show', 'Reschedule Declined')
      and b.id is distinct from p_exclude
      and coalesce(b.branch_id, public.main_branch()) = p_branch
  ),
  -- The busiest moment inside the wanted period starts either with it or with another booking.
  points as (select s as at from wanted union select h.s from held h, wanted w where h.s > w.s and h.s < w.e)
  select coalesce((select max((select count(distinct h.id) from held h where h.s <= p.at and h.e > p.at)) from points p), 0)
    < public.booking_capacity(p_branch)
$$;

create function public.employee_is_free(p_employee uuid, p_date date, p_time time, p_minutes int, p_exclude uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.bookings b
    cross join lateral (values
      (b.appointment_date, b.appointment_time),
      (case when b.status = 'New Slot Suggested' then b.suggested_date end, b.suggested_time)
    ) as x(d, t)
    where b.employee_id = p_employee and b.id is distinct from p_exclude
      and b.status not in ('Rejected', 'Cancelled', 'No Show', 'Reschedule Declined')
      and x.d = p_date
      and x.d + x.t < p_date + p_time + make_interval(mins => p_minutes)
      and x.d + x.t + make_interval(mins => coalesce(b.duration_minutes, public.slot_length(x.d))) > p_date + p_time
  )
$$;

-- Every insert and change goes through this, whichever screen or function made it.
create function public.check_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  live boolean := new.status not in ('Rejected', 'Cancelled', 'No Show', 'Reschedule Declined');
  revived boolean;
  moved boolean;
  suggested boolean;
  branch uuid := coalesce(new.branch_id, public.main_branch());
  d date; t time;
begin
  if not live then return new; end if;
  revived := tg_op = 'UPDATE' and old.status in ('Rejected', 'Cancelled', 'No Show', 'Reschedule Declined');
  moved := tg_op = 'INSERT' or revived
    or (new.appointment_date, new.appointment_time, new.duration_minutes, new.branch_id)
       is distinct from (old.appointment_date, old.appointment_time, old.duration_minutes, old.branch_id);
  suggested := new.status = 'New Slot Suggested' and new.suggested_date is not null and (tg_op = 'INSERT' or
    (new.suggested_date, new.suggested_time, new.status) is distinct from (old.suggested_date, old.suggested_time, old.status));
  if not moved and not suggested and new.employee_id is not distinct from old.employee_id then return new; end if;

  -- One change per day at a time, so two people cannot take the last free place together.
  for d in select x from unnest(array[new.appointment_date, new.suggested_date]) x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtext('booking:' || d::text));
  end loop;

  if moved or tg_op = 'INSERT' or new.employee_id is distinct from old.employee_id then
    d := new.appointment_date; t := new.appointment_time;
    if new.employee_id is not null and not public.employee_is_free(new.employee_id, d, t,
         coalesce(new.duration_minutes, public.slot_length(d)), new.id) then
      raise exception using errcode = '23P01', message = 'This employee is already booked at that time';
    end if;
  end if;
  if moved and not public.slot_has_room(new.appointment_date, new.appointment_time,
       coalesce(new.duration_minutes, public.slot_length(new.appointment_date)), new.id, branch) then
    raise exception 'That slot was just booked. Please choose another time';
  end if;
  if suggested then
    d := new.suggested_date; t := new.suggested_time;
    if not public.slot_has_room(d, t, coalesce(new.duration_minutes, public.slot_length(d)), new.id, branch)
       or (new.employee_id is not null and not public.employee_is_free(new.employee_id, d, t,
             coalesce(new.duration_minutes, public.slot_length(d)), new.id)) then
      raise exception 'That slot is already reserved';
    end if;
  end if;
  return new;
end $$;
create trigger bookings_check before insert or update on public.bookings
  for each row execute function public.check_booking();

-- A confirmed booking is linked to the customer with that phone number, creating one if needed.
create function public.link_booking_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text := public.normalize_phone(new.phone);
begin
  if new.customer_id is null and new.status in ('Accepted', 'Checked In', 'In Progress', 'Completed')
     and length(v_phone) between 7 and 15 and btrim(new.name) <> '' then
    insert into public.customers (name, phone, email, branch_id)
    values (btrim(new.name), new.phone, new.email, new.branch_id)
    on conflict (phone_normalized) do nothing;
    select id into new.customer_id from public.customers where phone_normalized = v_phone;
  end if;
  return new;
end $$;
create trigger bookings_customer before insert or update on public.bookings
  for each row execute function public.link_booking_customer();

-- ---------- The website's booking functions, same names and results, now employee-aware ----------
create or replace function public.get_available_slots(p_date date)
returns table(slot_time time)
language plpgsql security definer set search_path = public as $$
declare
  v_hours public.business_hours%rowtype;
  v_now timestamp := now() at time zone 'Asia/Kolkata';
begin
  if p_date is null or p_date < v_now::date then return; end if;
  select * into v_hours from public.business_hours where day_of_week = extract(dow from p_date)::integer;
  if not found or not v_hours.is_open then return; end if;
  if exists (select 1 from public.blocked_dates bd where bd.blocked_date = p_date) then return; end if;
  return query
  select gs::time
  from generate_series(
    p_date::timestamp + v_hours.open_time,
    p_date::timestamp + v_hours.close_time - make_interval(mins => v_hours.slot_minutes),
    make_interval(mins => v_hours.slot_minutes)
  ) gs
  where gs > v_now and public.slot_has_room(p_date, gs::time, v_hours.slot_minutes, null, public.main_branch())
  order by gs;
end $$;

create or replace function public.create_booking_public(
  p_name text, p_phone text, p_email text, p_service text, p_date date, p_time time, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_token uuid := gen_random_uuid();
  v_hours public.business_hours%rowtype;
begin
  if p_name is null or btrim(p_name) = '' then raise exception 'Name is required'; end if;
  if p_phone is null or btrim(p_phone) = '' then raise exception 'Phone number is required'; end if;
  if p_service is null or btrim(p_service) = '' then raise exception 'Service is required'; end if;
  if p_date is null or p_time is null then raise exception 'Date and time are required'; end if;
  if length(p_name) > 120 or length(p_phone) > 25 or length(p_service) > 200 or length(coalesce(p_notes, '')) > 2000 then
    raise exception 'One of the details is too long';
  end if;
  if p_date + p_time < now() at time zone 'Asia/Kolkata' then raise exception 'Please choose a future date'; end if;
  select * into v_hours from public.business_hours where day_of_week = extract(dow from p_date)::integer;
  if not found or not v_hours.is_open then raise exception 'The salon is closed on this day'; end if;
  if exists (select 1 from public.blocked_dates where blocked_date = p_date) then raise exception 'This date is unavailable'; end if;
  if p_time < v_hours.open_time or p_time >= v_hours.close_time then raise exception 'Please choose a time within business hours'; end if;
  if mod((extract(epoch from (p_time - v_hours.open_time)) / 60)::int, v_hours.slot_minutes) <> 0 then
    raise exception 'Please choose one of the available appointment slots';
  end if;

  insert into public.bookings (name, phone, email, service, appointment_date, appointment_time, notes, status, public_token)
  values (btrim(p_name), btrim(p_phone), nullif(btrim(coalesce(p_email, '')), ''), btrim(p_service),
    p_date, p_time, nullif(btrim(coalesce(p_notes, '')), ''), 'Pending', v_token)
  returning id into v_id;
  return jsonb_build_object('booking_id', v_id, 'public_token', v_token);
end $$;

create or replace function public.admin_suggest_booking_slot(p_booking_id uuid, p_date date, p_time time)
returns void language plpgsql security definer set search_path = public as $$
declare v_hours public.business_hours%rowtype;
begin
  if not public.has_perm('appointments') then raise exception 'You do not have permission to change appointments'; end if;
  if p_date < (now() at time zone 'Asia/Kolkata')::date then raise exception 'Please choose a future date'; end if;
  select * into v_hours from public.business_hours where day_of_week = extract(dow from p_date)::integer;
  if not found or not v_hours.is_open then raise exception 'The salon is closed on this day'; end if;
  if exists (select 1 from public.blocked_dates where blocked_date = p_date) then raise exception 'This date is blocked'; end if;
  if p_time < v_hours.open_time or p_time >= v_hours.close_time then raise exception 'Suggested time is outside business hours'; end if;
  update public.bookings set status = 'New Slot Suggested', suggested_date = p_date, suggested_time = p_time
  where id = p_booking_id and public.can_branch(branch_id);
  if not found then raise exception 'Booking not found'; end if;
end $$;

create or replace function public.respond_to_suggested_slot(p_token uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_booking public.bookings%rowtype;
begin
  select * into v_booking from public.bookings where public_token = p_token for update;
  if not found then raise exception 'Booking not found'; end if;
  if v_booking.status <> 'New Slot Suggested' or v_booking.suggested_date is null or v_booking.suggested_time is null then
    raise exception 'There is no new slot waiting for your response';
  end if;
  if lower(p_action) = 'accept' then
    update public.bookings set appointment_date = suggested_date, appointment_time = suggested_time,
      suggested_date = null, suggested_time = null, status = 'Accepted'
    where id = v_booking.id;
    return jsonb_build_object('ok', true, 'status', 'Accepted', 'message', 'Your new appointment time is confirmed.');
  elsif lower(p_action) = 'decline' then
    update public.bookings set suggested_date = null, suggested_time = null, status = 'Pending' where id = v_booking.id;
    return jsonb_build_object('ok', true, 'status', 'Pending', 'message', 'You declined the suggested slot. The salon can suggest another time.');
  end if;
  raise exception 'Action must be accept or decline';
end $$;

-- The first-generation booking function is no longer used by the website.
revoke all on function public.create_booking(text,text,text,text,date,time,text) from public, anon, authenticated;

-- Admin create / edit. Runs with the caller's own rights, so Row Level Security applies.
create function public.save_appointment(p jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_customer public.customers;
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_date date := (p ->> 'date')::date;
  v_time time := (p ->> 'time')::time;
  v_minutes int; v_count int; v_names text;
begin
  select * into v_customer from public.customers where id = (p ->> 'customer_id')::uuid;
  if not found then raise exception 'Select a customer'; end if;
  select coalesce(sum(s.duration_minutes), 0), count(*), string_agg(s.name, ', ' order by x.ordinality)
    into v_minutes, v_count, v_names
    from jsonb_array_elements(p -> 'services') with ordinality x
    join public.services s on s.id = (x.value ->> 'service_id')::uuid;
  if v_count = 0 or v_count <> jsonb_array_length(p -> 'services') then raise exception 'Select at least one service'; end if;

  if v_id is null then
    insert into public.bookings (name, phone, email, service, appointment_date, appointment_time, duration_minutes,
      customer_id, employee_id, branch_id, status, discount, notes, source, created_by)
    values (v_customer.name, v_customer.phone, v_customer.email, v_names, v_date, v_time, v_minutes,
      v_customer.id, v_employee, nullif(p ->> 'branch_id', '')::uuid, coalesce(p ->> 'status', 'Accepted'),
      coalesce((p ->> 'discount')::numeric, 0), nullif(btrim(p ->> 'notes'), ''), 'admin', auth.uid())
    returning id into v_id;
  else
    update public.bookings set name = v_customer.name, phone = v_customer.phone, service = v_names,
      appointment_date = v_date, appointment_time = v_time, duration_minutes = v_minutes,
      customer_id = v_customer.id, employee_id = v_employee, status = p ->> 'status',
      suggested_date = null, suggested_time = null,
      discount = coalesce((p ->> 'discount')::numeric, 0), notes = nullif(btrim(p ->> 'notes'), '')
    where id = v_id;
    if not found then raise exception 'You cannot edit this appointment'; end if;
    delete from public.appointment_services where appointment_id = v_id;
  end if;

  insert into public.appointment_services (appointment_id, service_id, price, duration_minutes, position)
  select v_id, s.id, coalesce((x.value ->> 'price')::numeric, s.price), s.duration_minutes, x.ordinality
    from jsonb_array_elements(p -> 'services') with ordinality x
    join public.services s on s.id = (x.value ->> 'service_id')::uuid;
  return v_id;
end $$;

-- Writes the items of a bill and recalculates its totals. Internal use only.
create function public.write_invoice_items(p_invoice uuid, p_items jsonb, p_bill_discount numeric, p_tax_rate numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  svc record;
  qty int;
  price numeric;
  disc numeric;
  pos int := 0;
  v_sub numeric := 0;
  v_item_disc numeric := 0;
  v_disc numeric;
  v_tax numeric;
  v_total numeric;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one service to the bill';
  end if;
  for item in select * from jsonb_array_elements(p_items) loop
    select s.name, c.name as category, s.price into svc
      from public.services s join public.service_categories c on c.id = s.category_id
      where s.id = (item ->> 'service_id')::uuid;
    if not found then raise exception 'Unknown service'; end if;
    qty := coalesce((item ->> 'quantity')::int, 1);
    price := round(coalesce((item ->> 'unit_price')::numeric, svc.price), 2);
    disc := round(coalesce((item ->> 'discount')::numeric, 0), 2);
    if disc < 0 or disc > qty * price then raise exception 'Discount on % is more than its price', svc.name; end if;
    insert into public.invoice_items (invoice_id, service_id, service_name, category_name, employee_id,
      quantity, unit_price, discount, line_total, position)
    values (p_invoice, (item ->> 'service_id')::uuid, svc.name, svc.category,
      nullif(item ->> 'employee_id', '')::uuid, qty, price, disc, qty * price - disc, pos);
    pos := pos + 1;
    v_sub := v_sub + qty * price;
    v_item_disc := v_item_disc + disc;
  end loop;
  if coalesce(p_bill_discount, 0) < 0 or coalesce(p_bill_discount, 0) > v_sub - v_item_disc then
    raise exception 'Bill discount is more than the bill amount';
  end if;
  v_disc := v_item_disc + round(coalesce(p_bill_discount, 0), 2);
  v_tax := round((v_sub - v_disc) * coalesce(p_tax_rate, 0) / 100, 2);
  v_total := v_sub - v_disc + v_tax;
  if exists (select 1 from public.invoices where id = p_invoice and amount_paid > v_total) then
    raise exception 'The new total is less than the amount already paid';
  end if;
  update public.invoices set subtotal = v_sub, discount = v_disc, bill_discount = coalesce(p_bill_discount, 0),
    tax_rate = coalesce(p_tax_rate, 0), tax_amount = v_tax, total = v_total,
    status = case when amount_paid >= v_total then 'paid' when amount_paid > 0 then 'partial' else 'pending' end
  where id = p_invoice;
end $$;

create function public.record_payment(p_invoice uuid, p_amount numeric, p_method text, p_reference text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  inv public.invoices;
  v_id uuid;
  v_amount numeric := round(p_amount, 2);
begin
  if not public.has_perm('billing') then raise exception 'You do not have permission to record payments'; end if;
  select * into inv from public.invoices where id = p_invoice for update;
  if not found or not public.can_branch(inv.branch_id) then raise exception 'Bill not found'; end if;
  if inv.is_void then raise exception 'This bill has been cancelled'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Payment must be more than zero'; end if;
  if v_amount > inv.balance then raise exception 'Payment is more than the pending balance of %', inv.balance; end if;
  insert into public.payments (invoice_id, customer_id, branch_id, amount, method, reference, paid_on)
  values (inv.id, inv.customer_id, inv.branch_id, v_amount, p_method, nullif(btrim(p_reference), ''), public.salon_today())
  returning id into v_id;
  update public.invoices set amount_paid = amount_paid + v_amount,
    status = case when amount_paid + v_amount >= total then 'paid' else 'partial' end
  where id = inv.id;
  return v_id;
end $$;

create function public.create_invoice(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_customer public.customers;
  v_appt public.bookings;
  v_date date := coalesce(nullif(p ->> 'billing_date', '')::date, public.salon_today());
  v_year int;
  v_next int;
  v_prefix text;
  v_branch uuid;
begin
  if not public.has_perm('billing') then raise exception 'You do not have permission to create bills'; end if;
  if v_date > public.salon_today() then raise exception 'Billing date cannot be in the future'; end if;
  select * into v_customer from public.customers where id = (p ->> 'customer_id')::uuid;
  if not found then raise exception 'Select a customer'; end if;
  if nullif(p ->> 'appointment_id', '') is not null then
    select * into v_appt from public.bookings where id = (p ->> 'appointment_id')::uuid for update;
    if not found or v_appt.customer_id is distinct from v_customer.id or not public.can_branch(v_appt.branch_id) then
      raise exception 'That appointment does not belong to this customer';
    end if;
    if v_appt.status in ('Cancelled', 'No Show', 'Rejected', 'Reschedule Declined') then raise exception 'A cancelled or missed appointment cannot be billed'; end if;
    if exists (select 1 from public.invoices where appointment_id = v_appt.id and not is_void) then
      raise exception 'This appointment has already been billed';
    end if;
  end if;
  v_branch := coalesce(v_appt.branch_id, public.my_branch(), nullif(p ->> 'branch_id', '')::uuid,
    (select id from public.branches where is_active order by created_at limit 1));

  -- A locked counter row keeps invoice numbers unique and without gaps.
  v_year := extract(year from v_date);
  insert into public.invoice_counters values (v_year, 1)
    on conflict (year) do update set last_number = public.invoice_counters.last_number + 1
    returning last_number into v_next;
  select invoice_prefix into v_prefix from public.app_settings;

  insert into public.invoices (invoice_number, customer_id, appointment_id, branch_id, billing_date, notes)
  values (v_prefix || '-' || v_year || '-' || lpad(v_next::text, 5, '0'), v_customer.id, v_appt.id, v_branch,
    v_date, nullif(btrim(p ->> 'notes'), ''))
  returning id into v_id;

  perform public.write_invoice_items(v_id, p -> 'items', (p ->> 'discount')::numeric, (p ->> 'tax_rate')::numeric);

  if coalesce((p ->> 'amount_paid')::numeric, 0) > 0 then
    perform public.record_payment(v_id, (p ->> 'amount_paid')::numeric, coalesce(p ->> 'method', 'cash'), p ->> 'reference');
  end if;
  if v_appt.id is not null then
    update public.bookings set status = 'Completed' where id = v_appt.id;
  end if;
  return v_id;
end $$;

create function public.update_invoice(p_invoice uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare inv public.invoices;
begin
  if not public.has_perm('billing.edit') then raise exception 'You do not have permission to edit bills'; end if;
  select * into inv from public.invoices where id = p_invoice for update;
  if not found or not public.can_branch(inv.branch_id) then raise exception 'Bill not found'; end if;
  if inv.is_void then raise exception 'This bill has been cancelled'; end if;
  delete from public.invoice_items where invoice_id = inv.id;
  perform public.write_invoice_items(inv.id, p -> 'items', (p ->> 'discount')::numeric, (p ->> 'tax_rate')::numeric);
  update public.invoices set notes = nullif(btrim(p ->> 'notes'), '') where id = inv.id;
end $$;

-- Bills are never deleted; the Super Admin can cancel one with a reason.
create function public.void_invoice(p_invoice uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Only the Super Admin can cancel a bill'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Give a reason for cancelling the bill'; end if;
  update public.invoices set is_void = true, void_reason = btrim(p_reason) where id = p_invoice and not is_void;
  if not found then raise exception 'Bill not found'; end if;
end $$;

create function public.convert_enquiry(p_enquiry uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  e public.enquiries;
  v_customer uuid;
begin
  select * into e from public.enquiries where id = p_enquiry;
  if not found then raise exception 'Enquiry not found'; end if;
  select id into v_customer from public.customers where phone_normalized = public.normalize_phone(e.phone);
  if v_customer is null then
    insert into public.customers (name, phone, email, address, branch_id)
    values (e.name, e.phone, e.email, e.address, e.branch_id) returning id into v_customer;
  end if;
  update public.enquiries set status = 'converted', customer_id = v_customer where id = p_enquiry;
  return v_customer;
end $$;

create view public.customer_summaries with (security_invoker = true) as
select c.*,
  coalesce(v.visits, 0)::int as total_visits,
  coalesce(s.spent, 0)::numeric(12,2) as total_spent,
  v.last_visit
from public.customers c
left join lateral (
  select count(*) as visits, max(d) as last_visit from (
    select billing_date as d from public.invoices where customer_id = c.id and not is_void
    union
    select appointment_date from public.bookings
      where customer_id = c.id and status = 'Completed'
  ) x
) v on true
left join lateral (
  select sum(amount_paid) as spent from public.invoices where customer_id = c.id and not is_void
) s on true;

-- One row per service on a bill. The amount paid is split across the lines so that
-- adding the rows of a bill always gives exactly what was paid.
create view public.customer_transactions with (security_invoker = true) as
with lines as (
  select it.*, i.invoice_number, i.billing_date, i.customer_id, i.branch_id, i.total, i.amount_paid,
    sum(it.line_total) over w as bill_lines,
    sum(it.line_total) over (w order by it.position, it.id) as running
  from public.invoice_items it
  join public.invoices i on i.id = it.invoice_id
  where not i.is_void
  window w as (partition by it.invoice_id)
)
select l.id as item_id, l.invoice_id, l.invoice_number, l.billing_date, l.customer_id, l.branch_id,
  c.name as customer_name, c.phone, l.service_id, l.service_name, l.category_name,
  l.employee_id, e.name as employee_name, l.quantity,
  coalesce(round(l.total * l.running / nullif(l.bill_lines, 0), 2)
    - round(l.total * (l.running - l.line_total) / nullif(l.bill_lines, 0), 2), 0) as net_amount,
  coalesce(round(l.amount_paid * l.running / nullif(l.bill_lines, 0), 2)
    - round(l.amount_paid * (l.running - l.line_total) / nullif(l.bill_lines, 0), 2), 0) as amount_paid
from lines l
join public.customers c on c.id = l.customer_id
left join public.employees e on e.id = l.employee_id;

-- ---------- Dashboard ----------
create function public.dashboard_data() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with t as (select public.salon_today() as d, date_trunc('month', public.salon_today())::date as m),
  inv as (select i.* from public.invoices i where not i.is_void),
  appt as (select a.appointment_date as day, a.status from public.bookings a)
  select jsonb_build_object(
    'today_sales', (select coalesce(sum(total), 0) from inv, t where billing_date = t.d),
    'today_appointments', (select count(*) from appt, t where day = t.d and status not in ('Cancelled', 'No Show', 'Rejected', 'Reschedule Declined')),
    'total_customers', (select count(*) from public.customers where is_active),
    'new_customers', (select count(*) from public.customers, t where registration_date >= t.m),
    'today_enquiries', (select count(*) from public.enquiries, t where enquiry_date = t.d),
    'pending_payments', (select coalesce(sum(balance), 0) from inv),
    'completed_appointments', (select count(*) from appt, t where day = t.d and status = 'Completed'),
    'month_revenue', (select coalesce(sum(total), 0) from inv, t where billing_date >= t.m),
    'daily_sales', (select jsonb_agg(jsonb_build_object('label', to_char(g, 'DD Mon'),
        'value', (select coalesce(sum(total), 0) from inv where billing_date = g::date)) order by g)
      from t, generate_series(t.d - 13, t.d, interval '1 day') g),
    'monthly_revenue', (select jsonb_agg(jsonb_build_object('label', to_char(g, 'Mon YY'),
        'value', (select coalesce(sum(total), 0) from inv
          where billing_date >= g::date and billing_date < (g + interval '1 month')::date)) order by g)
      from t, generate_series(t.m - interval '11 months', t.m::timestamp, interval '1 month') g),
    'visits', (select jsonb_agg(jsonb_build_object('label', to_char(g, 'DD Mon'),
        'value', (select count(distinct customer_id) from inv where billing_date = g::date)) order by g)
      from t, generate_series(t.d - 13, t.d, interval '1 day') g),
    'popular_services', (select coalesce(jsonb_agg(x), '[]') from (
        select service_name as label, sum(quantity) as value from public.customer_transactions, t
        where billing_date > t.d - 90 group by 1 order by 2 desc, 1 limit 6) x),
    'employee_performance', (select coalesce(jsonb_agg(x), '[]') from (
        select employee_name as label, sum(net_amount) as value from public.customer_transactions, t
        where billing_date >= t.m and employee_name is not null group by 1 order by 2 desc limit 6) x)
  )
$$;

-- The signed-in employee's own work, even without the Reports permission.
create function public.my_activity(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.date desc), '[]') from (
    select i.billing_date as date, i.invoice_number as invoice, c.name as customer,
      it.service_name as service, it.quantity, it.line_total as amount
    from public.invoice_items it
    join public.invoices i on i.id = it.invoice_id and not i.is_void
    join public.customers c on c.id = i.customer_id
    where public.is_active_user() and it.employee_id = public.my_employee_id()
      and i.billing_date between p_from and p_to
  ) x
$$;

-- ---------- Function grants. Signed-out visitors get only the website's own functions. ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = any (array[
      'salon_today','is_active_user','is_super_admin','has_perm','my_branch','can_branch','my_employee_id','normalize_phone',
      'keep_one_owner','set_default_branch','guard_customer_deactivation','log_enquiry_history','apply_inventory_transaction',
      'guard_stock','write_audit_log','main_branch','slot_length','booking_capacity','slot_has_room','employee_is_free',
      'check_booking','link_booking_customer','write_invoice_items','record_payment','create_invoice','update_invoice',
      'void_invoice','save_appointment','convert_enquiry','dashboard_data','my_activity'])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname = any (array['salon_today','is_active_user','is_super_admin','has_perm','my_branch','can_branch',
        'my_employee_id','normalize_phone','main_branch','record_payment','create_invoice','update_invoice','void_invoice',
        'save_appointment','convert_enquiry','dashboard_data','my_activity']) then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
revoke all on public.customer_summaries, public.customer_transactions from public, anon, authenticated;
grant select on public.customer_summaries, public.customer_transactions to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
