import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, money, time } from "@/lib/crm/format";
import { APPOINTMENT_STATUS, PAYMENT_METHODS, PAYMENT_STATUS } from "@/lib/crm/constants";
import { BOOKING_COLUMNS, toAppt } from "@/lib/crm/bookings";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";
import { deleteCustomer, setCustomerActive } from "../actions";

export const metadata = { title: "Customer profile" };

export default async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("customers");
  const { id } = await params;
  const supabase = await db();
  const [{ data: c }, tx, appts, bills, payments] = await Promise.all([
    supabase.from("customer_summaries").select("*").eq("id", id).maybeSingle(),
    supabase.from("customer_transactions").select("*").eq("customer_id", id).order("billing_date", { ascending: false }).limit(500),
    supabase.from("bookings").select(BOOKING_COLUMNS).eq("customer_id", id).order("appointment_date", { ascending: false }).order("appointment_time", { ascending: false }).limit(200),
    supabase.from("invoices").select("*").eq("customer_id", id).order("billing_date", { ascending: false }).limit(200),
    supabase.from("payments").select("*, invoices(invoice_number, is_void)").eq("customer_id", id).order("created_at", { ascending: false }).limit(200),
  ]);
  if (!c) notFound();
  const seesMoney = can(me, "billing", "reports");
  const seesAppts = can(me, "appointments", "billing", "reports", "customers");

  const info: [string, string][] = [
    ["Phone", c.phone], ["WhatsApp", c.whatsapp], ["Email", c.email], ["Date of Birth", c.date_of_birth && date(c.date_of_birth)],
    ["Gender", c.gender], ["Area / City", c.city], ["Address", c.address], ["Registered", date(c.registration_date)], ["Notes", c.notes],
  ];

  return (
    <>
      <PageHeader title={c.name} subtitle={c.code}>
        <Link className="btn" href={`/admin/customers/${id}/edit`}>Edit</Link>
        {can(me, "appointments") && <Link className="btn" href={`/admin/appointments/new?customer=${id}`}>Book appointment</Link>}
        {can(me, "billing") && <Link className="btn btn-gold" href={`/admin/billing/new?customer=${id}`}>New bill</Link>}
      </PageHeader>
      {!c.is_active && <p className="mb-3"><Badge value="inactive" label="Deactivated customer" /></p>}

      <div className="grid gap-3 sm:grid-cols-3">
        {[["Total visits", c.total_visits], ["Total spent", seesMoney ? money(c.total_spent) : "—"], ["Last visit", date(c.last_visit)]].map(([label, value]) => (
          <div key={label} className="card border-t-4 border-t-gold"><div className="text-xs text-slate-500">{label}</div><div className="text-2xl font-bold text-navy">{value}</div></div>
        ))}
      </div>

      <section className="card mt-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          {info.map(([label, value]) => (
            <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="break-words">{value || "—"}</dd></div>
          ))}
        </dl>
      </section>

      {seesMoney && (
        <section className="card mt-4">
          <h2 className="mb-3 font-semibold text-navy">Visit history &amp; services taken</h2>
          {tx.data?.length ? (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Date</th><th>Service</th><th>Category</th><th>Employee</th><th>Qty</th><th>Amount</th><th>Paid</th><th>Bill</th></tr></thead>
              <tbody>{tx.data.map((t) => (
                <tr key={t.item_id}>
                  <td>{date(t.billing_date)}</td><td>{t.service_name}</td><td>{t.category_name}</td><td>{t.employee_name ?? "—"}</td>
                  <td>{t.quantity}</td><td>{money(t.net_amount)}</td><td>{money(t.amount_paid)}</td>
                  <td><Link className="link" href={`/admin/billing/${t.invoice_id}`}>{t.invoice_number}</Link></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty>No services billed yet.</Empty>}
        </section>
      )}

      {seesAppts && (
        <section className="card mt-4">
          <h2 className="mb-3 font-semibold text-navy">Appointment history</h2>
          {appts.data?.length ? (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Date</th><th>Time</th><th>Services</th><th>Employee</th><th>Status</th></tr></thead>
              <tbody>{appts.data.map(toAppt).map((a) => (
                <tr key={a.id}>
                  <td><Link className="link" href={`/admin/appointments/${a.id}`}>{date(a.starts_at)}</Link></td><td>{time(a.starts_at)}</td>
                  <td>{a.service}</td><td>{a.employee ?? "—"}</td>
                  <td><Badge value={a.status} label={APPOINTMENT_STATUS[a.status]} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty>No appointments yet.</Empty>}
        </section>
      )}

      {seesMoney && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section className="card">
            <h2 className="mb-3 font-semibold text-navy">Bills</h2>
            {bills.data?.length ? (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Invoice</th><th>Date</th><th>Total</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>{bills.data.map((b) => (
                  <tr key={b.id}>
                    <td><Link className="link" href={`/admin/billing/${b.id}`}>{b.invoice_number}</Link></td><td>{date(b.billing_date)}</td>
                    <td>{money(b.total)}</td><td>{money(b.is_void ? 0 : b.balance)}</td>
                    <td>{b.is_void ? <Badge value="cancelled" label="Cancelled" /> : <Badge value={b.status} label={PAYMENT_STATUS[b.status as keyof typeof PAYMENT_STATUS]} />}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            ) : <Empty>No bills yet.</Empty>}
          </section>
          <section className="card">
            <h2 className="mb-3 font-semibold text-navy">Payment history</h2>
            {payments.data?.length ? (
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th>Amount</th></tr></thead>
                <tbody>{payments.data.map((p) => (
                  <tr key={p.id}>
                    <td>{date(p.paid_on)}</td><td>{p.invoices.invoice_number} {p.invoices.is_void && <Badge value="cancelled" label="Cancelled" />}</td>
                    <td>{PAYMENT_METHODS[p.method as keyof typeof PAYMENT_METHODS]}</td><td>{money(p.amount)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            ) : <Empty>No payments yet.</Empty>}
          </section>
        </div>
      )}

      {can(me, "customers.delete") && (
        <div className="mt-6 flex flex-wrap gap-3">
          <ActionForm action={setCustomerActive.bind(null, id, !c.is_active)} submit={c.is_active ? "Deactivate customer" : "Restore customer"} buttonClass="btn btn-danger" />
          {me.isSuper && <ActionForm action={deleteCustomer.bind(null, id)} submit="Delete permanently" buttonClass="btn btn-danger"
            confirm="Delete this customer permanently? Customers with any history cannot be deleted." />}
        </div>
      )}
    </>
  );
}
