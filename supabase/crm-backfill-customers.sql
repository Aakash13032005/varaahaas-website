-- Optional, run once after supabase/crm: adds customers for bookings accepted before the CRM. Safe to run again.
begin;
  -- Customers from bookings the salon already accepted. Existing phone numbers are never duplicated.
  insert into public.customers (name, phone, email, branch_id, registration_date)
  select distinct on (public.normalize_phone(b.phone)) btrim(b.name), b.phone, b.email, b.branch_id,
    (b.created_at at time zone 'Asia/Kolkata')::date
  from public.bookings b
  where b.customer_id is null and b.status in ('Accepted', 'Checked In', 'In Progress', 'Completed')
    and length(public.normalize_phone(b.phone)) between 7 and 15 and btrim(b.name) <> ''
  order by public.normalize_phone(b.phone), b.created_at
  on conflict (phone_normalized) do nothing;
  update public.bookings b set customer_id = c.id from public.customers c
  where b.customer_id is null and b.status in ('Accepted', 'Checked In', 'In Progress', 'Completed')
    and c.phone_normalized = public.normalize_phone(b.phone);
commit;
