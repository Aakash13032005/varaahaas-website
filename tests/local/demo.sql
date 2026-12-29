-- Invented demo records for the LOCAL preview only. Run by tests/local/preview.sh.
begin;
select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated', 'email', email)::text, true)
  from auth.users where email = 'varaahas@gmail.com';
update public.admin_members set full_name = 'Demo Owner' where role = 'owner';

insert into public.employees (name, designation, phone, joining_date) values
  ('Asha', 'Senior Stylist', '9000010001', current_date - 700),
  ('Priya', 'Beautician', '9000010002', current_date - 420),
  ('Divya', 'Makeup Artist', '9000010003', current_date - 200);

insert into public.customers (name, phone, city, gender, registration_date)
select n, '90000' || lpad(i::text, 5, '0'), 'Chennai', 'Female', current_date - (i * 6)::int
from unnest(array['Meena R','Kavitha S','Lakshmi N','Anitha K','Deepa M','Revathi P','Sangeetha V','Nithya B',
  'Swathi J','Harini G','Pooja T','Janani D']) with ordinality u(n, i);

create temp table c on commit drop as select id, row_number() over (order by code) - 1 as n from public.customers;
create temp table s on commit drop as select id, row_number() over (order by name, id) - 1 as n from public.services;
create temp table e on commit drop as select id, row_number() over (order by code) - 1 as n from public.employees;

-- Appointments from two weeks ago to a week ahead; past ones are billed.
do $$
declare
  k int := 0; d date; j int; appt uuid; cust uuid; svc uuid; emp uuid; t time; inv uuid; due numeric;
begin
  for d in select g::date from generate_series(current_date - 14, current_date + 7, interval '1 day') g
    where extract(dow from g) <> 0 loop
    for j in 0..2 loop
      k := k + 1;
      select id into cust from c where n = k % (select count(*) from c);
      select id into svc from s where n = (k * 7) % (select count(*) from s);
      select id into emp from e where n = j;
      t := (array['10:00','12:30','15:00'])[j + 1]::time;
      appt := public.save_appointment(jsonb_build_object('customer_id', cust, 'employee_id', emp, 'date', d, 'time', t,
        'status', case when d = current_date and j = 1 then 'Checked In' else 'Accepted' end,
        'services', jsonb_build_array(jsonb_build_object('service_id', svc))));
      if d < current_date then
        inv := public.create_invoice(jsonb_build_object('customer_id', cust, 'appointment_id', appt, 'billing_date', d,
          'items', jsonb_build_array(jsonb_build_object('service_id', svc, 'employee_id', emp))));
        select balance into due from public.invoices where id = inv;
        if due > 0 and k % 7 <> 0 then
          perform public.record_payment(inv, case when k % 5 = 0 then round(due / 2) else due end,
            (array['cash','upi','card'])[k % 3 + 1]);
        end if;
      end if;
    end loop;
  end loop;
end $$;

-- Two website requests waiting for an answer.
insert into public.bookings (name, phone, service, appointment_date, appointment_time) values
  ('Website Guest One', '9000020001', 'Hair', current_date + 9, '11:00'),
  ('Website Guest Two', '9000020002', 'Bridal', current_date + 10, '16:00');

insert into public.enquiries (name, phone, enquiry_for, source, status, follow_up_date, enquiry_date) values
  ('Ramya Demo', '9000030001', 'Bridal package', 'Instagram', 'follow_up', current_date + 1, current_date),
  ('Shalini Demo', '9000030002', 'Hair colouring', 'Walk-in', 'new', null, current_date),
  ('Keerthi Demo', '9000030003', 'Facial', 'Phone', 'pending', current_date + 3, current_date - 4);

insert into public.feedbacks (customer_id, rating, comments, feedback_date)
select id, 5 - (n % 3), (array['Lovely service and very clean.','Happy with the facial.','Had to wait a little.'])[n % 3 + 1],
  current_date - n::int from c where n < 6;

insert into public.vendors (name, phone) values ('Demo Beauty Supplies', '9000040001'), ('Demo Salon Wholesale', '9000040002');
insert into public.products (name, category, vendor_id, unit, sale_price, cost_price, reorder_level)
select p.n, p.cat, (select id from public.vendors order by name limit 1), 'pcs', p.sale, p.cost, p.low
from (values ('Argan Shampoo 1L','Hair care',950,620,4,12), ('Keratin Conditioner','Hair care',780,500,4,3),
  ('Gold Facial Kit','Skin care',1200,800,5,9), ('Wax Strips','Consumables',250,140,10,6),
  ('Nail Polish Set','Nails',600,380,3,15)) p(n, cat, sale, cost, low, qty);

-- Stock only changes through stock records.
insert into public.inventory_transactions (product_id, type, quantity, unit_cost, vendor_id, note)
select id, 'purchase', case name when 'Argan Shampoo 1L' then 12 when 'Keratin Conditioner' then 3
  when 'Gold Facial Kit' then 9 when 'Wax Strips' then 6 else 15 end, cost_price, vendor_id, 'Opening stock'
from public.products;
insert into public.inventory_transactions (product_id, type, quantity, note)
select id, 'usage', 2, 'Used in salon' from public.products where name in ('Argan Shampoo 1L', 'Gold Facial Kit');

insert into public.expenses (category, description, amount, method, expense_date) values
  ('Supplies', 'Towels and disposables', 1850, 'upi', current_date - 2),
  ('Utilities', 'Electricity bill', 4200, 'bank_transfer', current_date - 6),
  ('Rent', 'Monthly rent', 25000, 'bank_transfer', current_date - 12);
commit;
