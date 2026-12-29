import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePerm } from "@/lib/crm/auth";
import { activeBranches, activeEmployees, activeServices } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { date, money, time } from "@/lib/crm/format";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/crm/constants";
import { toAppt } from "@/lib/crm/bookings";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, PageHeader, Select } from "@/components/crm/ui";
import { AppointmentForm } from "../appointment-form";
import { assignEmployee, deleteBooking, linkCustomer, setStatus } from "../actions";
import { SuggestSlot, WhatsAppTools } from "./booking-tools";

export const metadata = { title: "Appointment" };

const NEXT: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = {
  Pending: ["Accepted", "Rejected"],
  "New Slot Suggested": ["Accepted", "Rejected"],
  Accepted: ["Checked In", "In Progress", "Completed", "No Show", "Cancelled"],
  "Checked In": ["In Progress", "Completed", "Cancelled"],
  "In Progress": ["Completed", "Cancelled"],
  Completed: [],
  Rejected: ["Accepted"],
  "Reschedule Declined": ["Accepted", "Cancelled"],
  Cancelled: ["Accepted"],
  "No Show": ["Accepted"],
};
const DANGER = ["Rejected", "Cancelled", "No Show"];

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("appointments", "billing");
  const { id } = await params;
  const supabase = await db();
  const [{ data: a }, { data: bill }] = await Promise.all([
    supabase.from("bookings").select("*, employees(name), appointment_services(service_id, price, position, services(name))").eq("id", id).maybeSingle(),
    supabase.from("invoices").select("id, invoice_number").eq("appointment_id", id).eq("is_void", false).maybeSingle(),
  ]);
  if (!a) notFound();
  const appt = toAppt(a);
  const customer = a.customer_id
    ? (await supabase.from("customers").select("id, name, phone").eq("id", a.customer_id).maybeSingle()).data
    : null;
  const lines = [...a.appointment_services].sort((x, y) => x.position - y.position);
  const total = lines.reduce((s, l) => s + Number(l.price), 0) - Number(a.discount ?? 0);
  const editable = can(me, "appointments");
  const open = !["Completed", "Cancelled", "Rejected", "No Show", "Reschedule Declined"].includes(a.status);
  const employees = await activeEmployees();

  return (
    <>
      <PageHeader title={a.name} subtitle={`${date(a.appointment_date)} · ${time(appt.starts_at)} – ${time(appt.ends_at)}`}>
        <Link href="/admin/appointments" className="btn">Back to calendar</Link>
        {bill ? <Link href={`/admin/billing/${bill.id}`} className="btn btn-primary">View bill {bill.invoice_number}</Link>
          : can(me, "billing") && customer && !DANGER.includes(a.status) &&
            <Link href={`/admin/billing/new?appointment=${id}`} className="btn btn-primary">Proceed to billing</Link>}
      </PageHeader>

      <section className="card mb-4 space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Badge value={a.status} label={APPOINTMENT_STATUS[a.status as AppointmentStatus] ?? a.status} />
          <span>{a.phone}</span>{a.email && <span>{a.email}</span>}
          <span>With <b>{a.employees?.name ?? "Unassigned"}</b></span>
          <span className="text-slate-400">{a.source === "admin" ? "Added by the salon" : "Booked on the website"}</span>
          {customer && can(me, "customers") && <Link className="link" href={`/admin/customers/${customer.id}`}>Customer profile →</Link>}
        </div>
        {lines.length ? (
          <ul className="space-y-1">
            {lines.map((l, i) => <li key={i} className="flex max-w-md justify-between"><span>{(l.services as unknown as { name: string }).name}</span><span>{money(l.price)}</span></li>)}
            <li className="flex max-w-md justify-between border-t pt-1 font-semibold"><span>Total after discount</span><span>{money(Math.max(0, total))}</span></li>
          </ul>
        ) : <p>Requested service: <b>{a.service}</b></p>}
        {a.notes && <p className="text-slate-600">Notes: {a.notes}</p>}
        {a.suggested_date && (
          <p className="bg-brand-light rounded-lg px-3 py-2">Suggested slot: <b>{date(a.suggested_date)} at {time(`${a.suggested_date}T${a.suggested_time}+05:30`)}</b>. Waiting for the customer to answer.</p>
        )}

        {editable && (
          <>
            <div className="flex flex-wrap gap-2">
              {(NEXT[a.status as AppointmentStatus] ?? []).map((s) => (
                <ActionForm key={s} action={setStatus.bind(null, id, s)} submit={s === "Accepted" ? "Accept / Confirm" : s === "Rejected" ? "Reject" : APPOINTMENT_STATUS[s]}
                  buttonClass={`btn btn-sm ${DANGER.includes(s) ? "btn-danger" : s === "Accepted" ? "btn-primary" : ""}`}
                  confirm={DANGER.includes(s) ? `Mark this appointment as ${s}?` : undefined} />
              ))}
              {!customer && can(me, "customers") && <ActionForm action={linkCustomer.bind(null, id)} submit="Add to customers" buttonClass="btn btn-sm" />}
            </div>
            <WhatsAppTools booking={a} />
          </>
        )}
      </section>

      {editable && open && (
        <div className="mb-4 grid gap-4 lg:grid-cols-2">
          <section className="card">
            <h2 className="mb-3 font-semibold">Assigned employee</h2>
            <ActionForm key={a.employee_id ?? "none"} action={assignEmployee.bind(null, id)} submit="Save" className="flex flex-wrap items-end gap-2" buttonClass="btn">
              <Select name="employee_id" defaultValue={a.employee_id ?? ""} blank="Unassigned" options={employees} aria-label="Employee" />
            </ActionForm>
            {!employees.length && <p className="mt-2 text-xs text-slate-500">Add employees under Staff / Employees.</p>}
          </section>
          <section className="card">
            <h2 className="mb-3 font-semibold">Suggest another time</h2>
            <SuggestSlot id={id} />
          </section>
        </div>
      )}

      {editable && customer && (
        <details className="mb-4">
          <summary className="text-navy mb-3 cursor-pointer font-semibold">Edit services, price or time</summary>
          <AppointmentForm
            key={a.status}
            values={{
              id, customer, date: a.appointment_date, time: a.appointment_time.slice(0, 5),
              employee_id: a.employee_id ?? "", branch_id: a.branch_id ?? "",
              status: a.status === "New Slot Suggested" ? "Accepted" : a.status,
              discount: Number(a.discount ?? 0), notes: a.notes ?? "",
              services: lines.map((l) => ({ service_id: l.service_id, price: Number(l.price) })),
            }}
            services={await activeServices()} employees={employees} branches={await activeBranches()}
          />
        </details>
      )}

      {editable && !bill && (
        <ActionForm action={deleteBooking.bind(null, id)} submit="Delete booking" buttonClass="btn btn-sm btn-danger"
          confirm="Delete this booking permanently? This cannot be undone." />
      )}
    </>
  );
}
