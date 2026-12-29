import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, money, time } from "@/lib/crm/format";
import { APPOINTMENT_STATUS } from "@/lib/crm/constants";
import { BOOKING_COLUMNS, toAppt } from "@/lib/crm/bookings";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";
import { StaffForm } from "../staff-form";
import { setEmployeeActive } from "../actions";

export const metadata = { title: "Employee" };

export default async function Employee({ params }: { params: Promise<{ id: string }> }) {
  await requireSuper();
  const { id } = await params;
  const supabase = await db();
  const [{ data: e }, { data: secret }, appts, work] = await Promise.all([
    supabase.from("employees").select("*").eq("id", id).maybeSingle(),
    supabase.from("employee_private").select("*").eq("employee_id", id).maybeSingle(),
    supabase.from("bookings").select(BOOKING_COLUMNS).eq("employee_id", id).order("appointment_date", { ascending: false }).order("appointment_time", { ascending: false }).limit(50),
    supabase.from("customer_transactions").select("item_id, invoice_id, billing_date, customer_name, service_name, quantity, net_amount").eq("employee_id", id).order("billing_date", { ascending: false }).limit(1000),
  ]);
  if (!e) notFound();
  const lines = work.data ?? [];
  const sales = lines.reduce((s, l) => s + Number(l.net_amount), 0);
  const done = lines.reduce((s, l) => s + l.quantity, 0);
  const history = (appts.data ?? []).map(toAppt);

  return (
    <>
      <PageHeader title={e.name} subtitle={`${e.code}${e.designation ? ` · ${e.designation}` : ""}`}>
        <Link href="/admin/staff" className="btn">All staff</Link>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge value={e.is_active ? "active" : "inactive"} label={e.is_active ? "Active" : "Deactivated"} />
        <ActionForm action={setEmployeeActive.bind(null, id, !e.is_active)} submit={e.is_active ? "Deactivate employee" : "Activate employee"}
          buttonClass={`btn btn-sm ${e.is_active ? "btn-danger" : ""}`} confirm={e.is_active ? `Deactivate ${e.name}? They will no longer be bookable. Manage their sign-in under User Management.` : undefined} />
      </div>
      <StaffForm staff={{ ...e, address: secret?.address, salary: secret?.salary }} />

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[["Sales", money(sales)], ["Services completed", done], ["Recent appointments", history.length]].map(([k, v]) => (
          <div key={k} className="card border-t-4 border-t-gold"><div className="text-xs text-slate-500">{k}</div><div className="text-2xl font-bold text-navy">{v}</div></div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">Services completed</h2>
          {lines.length ? (
            <div className="table-wrap max-h-96 overflow-y-auto"><table className="table">
              <thead><tr><th>Date</th><th>Customer</th><th>Service</th><th>Amount</th></tr></thead>
              <tbody>{lines.slice(0, 100).map((l) => (
                <tr key={l.item_id}><td><Link className="link" href={`/admin/billing/${l.invoice_id}`}>{date(l.billing_date)}</Link></td><td>{l.customer_name}</td><td>{l.service_name}</td><td>{money(l.net_amount)}</td></tr>
              ))}</tbody>
            </table></div>
          ) : <Empty />}
        </section>
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">Appointment history</h2>
          {history.length ? (
            <div className="table-wrap max-h-96 overflow-y-auto"><table className="table">
              <thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Status</th></tr></thead>
              <tbody>{history.map((a) => (
                <tr key={a.id}>
                  <td><Link className="link" href={`/admin/appointments/${a.id}`}>{date(a.starts_at)}</Link></td><td>{time(a.starts_at)}</td>
                  <td>{a.name}</td>
                  <td><Badge value={a.status} label={APPOINTMENT_STATUS[a.status]} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty />}
        </section>
      </div>
    </>
  );
}
