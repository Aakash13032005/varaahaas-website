-- CRM 4/5: reports.
begin;
-- All reports in one place. Runs with the caller's rights (RLS applies) and returns
-- a single JSON value, so results are not cut off at the API row limit.
create function public.report_data(
  p_report text, p_from date, p_to date,
  p_customer text default null, p_phone text default null,
  p_service uuid default null, p_employee uuid default null
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  q text;
  result jsonb;
  unit text;
begin
  if not public.has_perm('reports') then raise exception 'You do not have permission to view reports'; end if;

  if p_report in ('sales_daily', 'sales_weekly', 'sales_monthly', 'sales_yearly') then
    unit := case p_report when 'sales_daily' then 'day' when 'sales_weekly' then 'week'
      when 'sales_monthly' then 'month' else 'year' end;
    q := format($q$
      select date_trunc(%L, billing_date)::date as period, count(*) as bills, sum(subtotal) as gross,
        sum(discount) as discount, sum(tax_amount) as tax, sum(total) as sales,
        sum(amount_paid) as paid, sum(balance) as pending
      from public.invoices where not is_void and billing_date between $1 and $2
      group by 1 order by 1 desc$q$, unit);
  elsif p_report = 'sales_range' then
    q := $q$
      select i.billing_date as date, i.invoice_number as invoice, c.name as customer, c.phone,
        i.total, i.amount_paid as paid, i.balance as pending, i.status
      from public.invoices i join public.customers c on c.id = i.customer_id
      where not i.is_void and i.billing_date between $1 and $2
        and ($3 is null or c.name ilike '%' || $3 || '%')
        and ($4 is null or c.phone_normalized like '%' || public.normalize_phone($4) || '%')
      order by i.billing_date desc, i.invoice_number desc$q$;
  elsif p_report = 'collections' then
    q := $q$
      select p.paid_on as date, i.invoice_number as invoice, c.name as customer, c.phone, p.method, p.reference, p.amount
      from public.payments p join public.invoices i on i.id = p.invoice_id and not i.is_void
      join public.customers c on c.id = p.customer_id
      where p.paid_on between $1 and $2
      order by p.paid_on desc, p.created_at desc$q$;
  elsif p_report = 'pending' then
    q := $q$
      select i.billing_date as date, i.invoice_number as invoice, c.name as customer, c.phone,
        i.total, i.amount_paid as paid, i.balance as pending
      from public.invoices i join public.customers c on c.id = i.customer_id
      where not i.is_void and i.balance > 0 and i.billing_date between $1 and $2
      order by i.billing_date$q$;
  elsif p_report in ('customers_all', 'customers_new', 'customers_existing', 'customers_frequent') then
    q := $q$
      select code as customer_id, name, phone, email, registration_date as registered,
        total_visits as visits, total_spent as spent, last_visit
      from public.customer_summaries where ($3 is null or name ilike '%' || $3 || '%')
        and ($4 is null or phone_normalized like '%' || public.normalize_phone($4) || '%') $q$
      || case p_report
        when 'customers_new' then ' and registration_date between $1 and $2 order by registration_date desc'
        when 'customers_existing' then ' and registration_date < $1 and total_visits > 0 order by name'
        when 'customers_frequent' then ' and total_visits > 0 order by total_visits desc, total_spent desc limit 100'
        else ' order by name' end;
  elsif p_report = 'customer_visits' then
    q := $q$
      select billing_date as date, customer_name as customer, phone, string_agg(service_name, ', ' order by service_name) as services,
        invoice_number as invoice, sum(net_amount) as amount, sum(amount_paid) as paid
      from public.customer_transactions
      where billing_date between $1 and $2
        and ($3 is null or customer_name ilike '%' || $3 || '%')
        and ($4 is null or public.normalize_phone(phone) like '%' || public.normalize_phone($4) || '%')
      group by invoice_id, billing_date, customer_name, phone, invoice_number
      order by billing_date desc, invoice_number desc$q$;
  elsif p_report = 'customer_export' then
    q := $q$
      select customer_name, phone as phone_number, billing_date as date, service_name as service_taken, amount_paid
      from public.customer_transactions
      where billing_date between $1 and $2
        and ($3 is null or customer_name ilike '%' || $3 || '%')
        and ($4 is null or public.normalize_phone(phone) like '%' || public.normalize_phone($4) || '%')
        and ($5 is null or service_id = $5)
        and ($6 is null or employee_id = $6)
      order by billing_date desc, invoice_number desc$q$;
  elsif p_report in ('appointments_daily', 'appointments_monthly') then
    unit := case p_report when 'appointments_daily' then 'day' else 'month' end;
    q := format($q$
      select date_trunc(%L, appointment_date)::date as period, count(*) as total,
        count(*) filter (where status = 'Completed') as completed,
        count(*) filter (where status = 'Cancelled') as cancelled,
        count(*) filter (where status = 'No Show') as no_show
      from public.bookings
      where appointment_date between $1 and $2 and ($6 is null or employee_id = $6)
      group by 1 order by 1 desc$q$, unit);
  elsif p_report in ('appointments_completed', 'appointments_cancelled') then
    q := format($q$
      select a.appointment_date::text || ' ' || to_char(a.appointment_time, 'HH24:MI') as date_time,
        a.name as customer, a.phone, e.name as employee, a.service as services, a.notes
      from public.bookings a left join public.employees e on e.id = a.employee_id
      where a.status = %L and a.appointment_date between $1 and $2 and ($6 is null or a.employee_id = $6)
      order by a.appointment_date desc, a.appointment_time desc$q$,
      case p_report when 'appointments_completed' then 'Completed' else 'Cancelled' end);
  elsif p_report = 'appointments_employee' then
    q := $q$
      select coalesce(e.name, 'Unassigned') as employee, count(*) as total,
        count(*) filter (where a.status = 'Completed') as completed,
        count(*) filter (where a.status = 'Cancelled') as cancelled,
        count(*) filter (where a.status = 'No Show') as no_show
      from public.bookings a left join public.employees e on e.id = a.employee_id
      where a.appointment_date between $1 and $2 and ($6 is null or a.employee_id = $6)
      group by 1 order by 2 desc$q$;
  elsif p_report in ('services_popular', 'services_revenue') then
    q := $q$
      select service_name as service, category_name as category, sum(quantity) as times_taken,
        sum(net_amount) as revenue, sum(amount_paid) as paid
      from public.customer_transactions
      where billing_date between $1 and $2 and ($5 is null or service_id = $5)
      group by 1, 2 order by $q$
      || case p_report when 'services_popular' then '3 desc, 4 desc' else '4 desc, 3 desc' end;
  elsif p_report = 'category_revenue' then
    q := $q$
      select category_name as category, sum(quantity) as services, sum(net_amount) as revenue, sum(amount_paid) as paid
      from public.customer_transactions where billing_date between $1 and $2
      group by 1 order by 3 desc$q$;
  elsif p_report in ('employee_sales', 'employee_services') then
    q := case p_report when 'employee_sales' then $q$
      select coalesce(employee_name, 'Unassigned') as employee, count(distinct invoice_id) as bills,
        sum(quantity) as services, sum(net_amount) as sales, sum(amount_paid) as paid
      from public.customer_transactions
      where billing_date between $1 and $2 and ($6 is null or employee_id = $6)
      group by 1 order by 4 desc$q$
    else $q$
      select coalesce(employee_name, 'Unassigned') as employee, service_name as service,
        sum(quantity) as times_done, sum(net_amount) as value
      from public.customer_transactions
      where billing_date between $1 and $2 and ($6 is null or employee_id = $6)
        and ($5 is null or service_id = $5)
      group by 1, 2 order by 1, 3 desc$q$ end;
  elsif p_report = 'employee_performance' then
    q := $q$
      select e.name as employee,
        (select count(*) from public.bookings a where a.employee_id = e.id and a.status = 'Completed'
          and a.appointment_date between $1 and $2) as appointments_completed,
        coalesce(sum(t.quantity), 0) as services,
        count(distinct t.customer_id) as customers_served,
        coalesce(sum(t.net_amount), 0) as sales
      from public.employees e
      left join public.customer_transactions t on t.employee_id = e.id and t.billing_date between $1 and $2
      where ($6 is null or e.id = $6)
      group by e.id, e.name order by 5 desc, 1$q$;
  else
    raise exception 'Unknown report';
  end if;

  execute 'select coalesce(jsonb_agg(r), ''[]'') from (' || q || ') r'
    into result
    using p_from, p_to, nullif(btrim(p_customer), ''), nullif(btrim(p_phone), ''), p_service, p_employee;
  return result;
end $$;

revoke execute on function public.report_data(text, date, date, text, text, uuid, uuid) from public, anon;
grant execute on function public.report_data(text, date, date, text, text, uuid, uuid) to authenticated, service_role;
commit;
