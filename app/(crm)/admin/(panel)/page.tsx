import Link from "next/link";
import { can, requireUser } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, isoDate, money, time } from "@/lib/crm/format";
import { APPOINTMENT_STATUS, PAYMENT_STATUS } from "@/lib/crm/constants";
import { BOOKING_COLUMNS, toAppt, type Appt } from "@/lib/crm/bookings";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";
import { Chart } from "./charts";

export const metadata = { title: "Dashboard" };

type Bill = { id: string; invoice_number: string; billing_date: string; total: number; balance: number; status: string; customers: { name: string } };

function Panel({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-navy">{title}</h2>
        {href && <Link href={href} className="link text-xs">View all</Link>}
      </div>
      {children}
    </section>
  );
}

function Appointments({ rows, withDate }: { rows: Appt[]; withDate?: boolean }) {
  if (!rows.length) return <Empty>No appointments.</Empty>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((a) => (
        <li key={a.id}>
          <Link href={`/admin/appointments/${a.id}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:bg-slate-50">
            <span>
              <b className="font-medium">{a.name}</b>
              <span className="block text-xs text-slate-500">{withDate && `${date(a.starts_at)} · `}{time(a.starts_at)} · {a.employee ?? "Unassigned"}</span>
            </span>
            <Badge value={a.status} label={APPOINTMENT_STATUS[a.status]} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Bills({ rows, pending }: { rows: Bill[]; pending?: boolean }) {
  if (!rows.length) return <Empty>No bills.</Empty>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((b) => (
        <li key={b.id}>
          <Link href={`/admin/billing/${b.id}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:bg-slate-50">
            <span>
              <b className="font-medium">{b.customers.name}</b>
              <span className="block text-xs text-slate-500">{b.invoice_number} · {date(b.billing_date)}</span>
            </span>
            <span className="text-right">
              <b>{money(pending ? b.balance : b.total)}</b>
              <span className="block"><Badge value={b.status} label={PAYMENT_STATUS[b.status as keyof typeof PAYMENT_STATUS]} /></span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireUser();
  const { denied } = await searchParams;
  const supabase = await db();
  const today = isoDate();
  const BILL = "id, invoice_number, billing_date, total, balance, status, customers(name)";

  const money_ = can(me, "billing", "reports");
  const appts = can(me, "appointments", "billing", "reports");
  const custs = can(me, "customers", "appointments", "billing", "enquiries", "feedback", "reports");
  const enqs = can(me, "enquiries", "reports");

  const [stats, todays, upcoming, recentCustomers, recentBills, pending] = await Promise.all([
    supabase.rpc("dashboard_data"),
    supabase.from("bookings").select(BOOKING_COLUMNS).eq("appointment_date", today).not("status", "in", "(Cancelled,Rejected,\"Reschedule Declined\")").order("appointment_time").limit(8),
    supabase.from("bookings").select(BOOKING_COLUMNS).gt("appointment_date", today).in("status", ["Pending", "Accepted", "New Slot Suggested"]).order("appointment_date").order("appointment_time").limit(6),
    supabase.from("customers").select("id, name, phone, registration_date").order("created_at", { ascending: false }).limit(6),
    supabase.from("invoices").select(BILL).eq("is_void", false).order("created_at", { ascending: false }).limit(6),
    supabase.from("invoices").select(BILL).eq("is_void", false).gt("balance", 0).order("billing_date").limit(6),
  ]);
  if (stats.error) throw new Error(stats.error.message);
  const s = stats.data;

  const cards = [
    money_ && ["Today's Total Sales", money(s.today_sales)],
    appts && ["Today's Appointments", s.today_appointments],
    custs && ["Total Customers", s.total_customers],
    custs && ["New Customers This Month", s.new_customers],
    enqs && ["Today's Enquiries", s.today_enquiries],
    money_ && ["Pending Payments", money(s.pending_payments)],
    appts && ["Completed Today", s.completed_appointments],
    money_ && ["Monthly Revenue", money(s.month_revenue)],
  ].filter(Boolean) as [string, string | number][];

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Welcome, ${me.full_name || me.email} · ${date(today)}`}>
        {can(me, "customers") && <Link href="/admin/customers/new" className="btn">New customer</Link>}
        {can(me, "appointments") && <Link href="/admin/appointments/new" className="btn">New appointment</Link>}
        {can(me, "billing") && <Link href="/admin/billing/new" className="btn btn-gold">New bill</Link>}
      </PageHeader>
      {denied && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">You do not have access to that page.</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="card border-t-4 border-t-accent">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="mt-1 text-xl font-bold break-words text-navy sm:text-2xl">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {money_ && <>
          <Panel title="Daily Sales (14 days)"><Chart name="Sales" kind="area" currency data={s.daily_sales} /></Panel>
          <Panel title="Monthly Revenue (12 months)"><Chart name="Revenue" kind="bar" currency data={s.monthly_revenue} /></Panel>
          <Panel title="Most Popular Services (90 days)"><Chart name="Times taken" kind="hbar" data={s.popular_services} /></Panel>
          <Panel title="Customer Visits (14 days)"><Chart name="Customers" kind="line" data={s.visits} /></Panel>
          <Panel title="Employee Performance (this month)"><Chart name="Sales" kind="hbar" currency data={s.employee_performance} /></Panel>
        </>}
        {appts && <>
          <Panel title="Today's Appointments" href="/admin/appointments"><Appointments rows={(todays.data ?? []).map(toAppt)} /></Panel>
          <Panel title="Upcoming Appointments" href="/admin/appointments?view=list"><Appointments withDate rows={(upcoming.data ?? []).map(toAppt)} /></Panel>
        </>}
        {custs && (
          <Panel title="Recent Customers" href={can(me, "customers") ? "/admin/customers" : undefined}>
            {recentCustomers.data?.length ? (
              <ul className="divide-y divide-slate-100 text-sm">
                {recentCustomers.data.map((c) => (
                  <li key={c.id} className="flex justify-between py-2">
                    {can(me, "customers") ? <Link className="link" href={`/admin/customers/${c.id}`}>{c.name}</Link> : <span>{c.name}</span>}
                    <span className="text-slate-500">{c.phone}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No customers yet.</Empty>}
          </Panel>
        )}
        {money_ && <>
          <Panel title="Recent Transactions" href="/admin/billing"><Bills rows={(recentBills.data ?? []) as unknown as Bill[]} /></Panel>
          <Panel title="Pending Payments" href="/admin/billing?status=unpaid"><Bills pending rows={(pending.data ?? []) as unknown as Bill[]} /></Panel>
        </>}
      </div>
    </>
  );
}
