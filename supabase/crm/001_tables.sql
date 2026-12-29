-- CRM 1/5: new tables and new columns. Additive only: nothing is dropped, renamed or emptied.
begin;
create extension if not exists pg_trgm with schema extensions;

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  address text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.branches (name) values ('Main Branch');


-- Existing admin accounts gain a profile and per-module permissions. 'owner' is the Super Admin.
alter table public.admin_members
  add column full_name text not null default '',
  add column username text,
  add column branch_id uuid references public.branches (id),
  add column permissions text[] not null default '{appointments}'
    check (permissions <@ array['customers','customers.delete','appointments','billing','billing.edit','enquiries','feedback','reports','inventory','expenses']);
create unique index admin_members_username_key on public.admin_members (lower(username));

create sequence public.employee_code_seq;
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0'),
  profile_id uuid unique references public.admin_members (user_id) on delete set null,
  name text not null check (btrim(name) <> ''),
  phone text,
  email text,
  designation text,
  branch_id uuid references public.branches (id),
  joining_date date,
  is_active boolean not null default true,
  takes_appointments boolean not null default true,
  created_at timestamptz not null default now()
);

-- Sensitive staff data lives apart so only the Super Admin can read it.
create table public.employee_private (
  employee_id uuid primary key references public.employees (id) on delete cascade,
  address text,
  salary numeric(12,2) check (salary >= 0)
);

create table public.app_settings (
  id boolean primary key default true check (id),
  salon_name text not null default 'Varaahaas Beauty Salon',
  address text default 'No.44, Anna Salai, Lakshmi Nagar, Porur, Chennai, Tamil Nadu 600116',
  logo text,
  currency_symbol text not null default '₹' check (length(currency_symbol) between 1 and 5),
  phone text,
  email text,
  tax_id text,
  default_tax_rate numeric(5,2) not null default 0 check (default_tax_rate between 0 and 100),
  invoice_prefix text not null default 'VBS' check (invoice_prefix ~ '^[A-Za-z0-9]{1,8}$'),
  invoice_footer text default 'Thank you for visiting us!'
);
insert into public.app_settings default values;

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);
create unique index service_categories_name_key on public.service_categories (lower(name));

create table public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.service_categories (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  description text,
  price numeric(12,2) not null check (price >= 0),
  duration_minutes int not null default 30 check (duration_minutes between 5 and 720),
  is_active boolean not null default true,
  needs_review boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index services_name_key on public.services (category_id, lower(name));

create function public.normalize_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when length(d) = 12 and left(d, 2) = '91' then right(d, 10)
    when length(d) = 11 and left(d, 1) = '0' then right(d, 10)
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;

create sequence public.customer_code_seq;
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default 'CUS-' || lpad(nextval('public.customer_code_seq')::text, 5, '0'),
  name text not null check (btrim(name) <> ''),
  phone text not null check (length(public.normalize_phone(phone)) between 7 and 15),
  phone_normalized text generated always as (public.normalize_phone(phone)) stored,
  whatsapp text,
  email text,
  date_of_birth date,
  gender text check (gender in ('Female', 'Male', 'Other')),
  address text,
  city text,
  notes text,
  registration_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  branch_id uuid references public.branches (id),
  is_active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index customers_phone_key on public.customers (phone_normalized);
create index customers_name_trgm on public.customers using gin (name extensions.gin_trgm_ops);
create index customers_registration_idx on public.customers (registration_date);

-- The existing bookings table becomes the single appointment table.
alter table public.bookings
  add column customer_id uuid references public.customers (id) on delete restrict,
  add column employee_id uuid references public.employees (id) on delete restrict,
  add column branch_id uuid references public.branches (id),
  add column duration_minutes int check (duration_minutes between 5 and 1440),
  add column discount numeric(12,2) not null default 0 check (discount >= 0),
  add column source text not null default 'website',
  add column created_by uuid references auth.users (id) on delete set null;
create index bookings_date_idx on public.bookings (appointment_date);
create index bookings_customer_idx on public.bookings (customer_id);
create index bookings_employee_idx on public.bookings (employee_id, appointment_date);

create table public.appointment_services (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.bookings (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete restrict,
  price numeric(12,2) not null check (price >= 0),
  duration_minutes int not null check (duration_minutes > 0),
  position int not null default 0
);
create index appointment_services_appt_idx on public.appointment_services (appointment_id);

create table public.invoice_counters (
  year int primary key,
  last_number int not null
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  appointment_id uuid references public.bookings (id) on delete restrict,
  branch_id uuid references public.branches (id),
  billing_date date not null,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  bill_discount numeric(12,2) not null default 0,
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  tax_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0 check (total >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  balance numeric(12,2) generated always as (total - amount_paid) stored,
  status text not null default 'pending' check (status in ('paid', 'partial', 'pending')),
  notes text,
  is_void boolean not null default false,
  void_reason text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (amount_paid <= total)
);
create unique index invoices_appointment_key on public.invoices (appointment_id) where not is_void;
create index invoices_date_idx on public.invoices (billing_date);
create index invoices_customer_idx on public.invoices (customer_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  service_id uuid references public.services (id) on delete restrict,
  -- Names are copied so old bills never change when the price list does.
  service_name text not null,
  category_name text not null,
  employee_id uuid references public.employees (id) on delete restrict,
  quantity int not null check (quantity between 1 and 100),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  position int not null default 0
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);
create index invoice_items_employee_idx on public.invoice_items (employee_id);
create index invoice_items_service_idx on public.invoice_items (service_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  customer_id uuid not null references public.customers (id) on delete restrict,
  branch_id uuid references public.branches (id),
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('cash', 'upi', 'card', 'bank_transfer', 'other')),
  reference text,
  paid_on date not null,
  received_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_date_idx on public.payments (paid_on);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text not null check (length(public.normalize_phone(phone)) between 7 and 15),
  email text,
  address text,
  enquiry_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  enquiry_for text,
  enquiry_type text,
  source text,
  assigned_employee_id uuid references public.employees (id) on delete set null,
  follow_up_date date,
  notes text,
  status text not null default 'new'
    check (status in ('new','pending','follow_up','converted','not_interested','closed')),
  customer_id uuid references public.customers (id) on delete set null,
  branch_id uuid references public.branches (id),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index enquiries_date_idx on public.enquiries (enquiry_date);

create table public.enquiry_history (
  id bigint generated always as identity primary key,
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  status text not null,
  notes text,
  follow_up_date date,
  changed_by text,
  created_at timestamptz not null default now()
);
create index enquiry_history_idx on public.enquiry_history (enquiry_id);

create table public.feedbacks (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete restrict,
  rating int not null check (rating between 1 and 5),
  comments text,
  feedback_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  branch_id uuid references public.branches (id),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index vendors_name_key on public.vendors (lower(name));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  category text,
  vendor_id uuid references public.vendors (id) on delete restrict,
  unit text not null default 'pcs',
  sale_price numeric(12,2) not null default 0 check (sale_price >= 0),
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  reorder_level numeric(12,2) not null default 0 check (reorder_level >= 0),
  stock numeric(12,2) not null default 0 check (stock >= 0),
  branch_id uuid references public.branches (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete restrict,
  type text not null check (type in ('purchase', 'usage', 'sale', 'adjustment')),
  quantity numeric(12,2) not null check (quantity <> 0),
  unit_cost numeric(12,2) check (unit_cost >= 0),
  vendor_id uuid references public.vendors (id) on delete restrict,
  note text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (type = 'adjustment' or quantity > 0)
);
create index inventory_product_idx on public.inventory_transactions (product_id, created_at);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  category text not null check (btrim(category) <> ''),
  description text,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash', 'upi', 'card', 'bank_transfer', 'other')),
  branch_id uuid references public.branches (id),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (expense_date);

commit;
