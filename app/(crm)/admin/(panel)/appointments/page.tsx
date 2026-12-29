import Link from "next/link";
import { can, requirePerm } from "@/lib/crm/auth";
import { activeEmployees } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { addDays, date, isoDate, safeSearch, time } from "@/lib/crm/format";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/crm/constants";
import { BOOKING_COLUMNS, toAppt, type Appt } from "@/lib/crm/bookings";
import { Badge, Empty, PageHeader, Select } from "@/components/crm/ui";

export const metadata = { title: "Appointments" };
const COLORS: Record<AppointmentStatus, string> = {
  Pending: "border-amber-400 bg-amber-50", "New Slot Suggested": "border-accent bg-brand-light",
  Accepted: "border-blue-400 bg-blue-50", "Checked In": "border-brand bg-brand-light", "In Progress": "border-brand bg-brand-light",
  Completed: "border-green-500 bg-green-50", Cancelled: "border-red-300 bg-red-50 line-through opacity-60",
  Rejected: "border-red-300 bg-red-50 line-through opacity-60", "No Show": "border-red-300 bg-red-50 opacity-60", "Reschedule Declined": "border-red-300 bg-red-50 opacity-60",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekday = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;

export default async function Appointments({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePerm("appointments");
  const sp = await searchParams;
  const q = safeSearch(sp.q);
  const view = ["day", "week", "month", "list"].includes(sp.view ?? "") ? sp.view! : q ? "list" : "day";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : isoDate();

  let from = day, to = day;
  if (view === "week") { from = addDays(day, -weekday(day)); to = addDays(from, 6); }
  if (view === "month") {
    const first = day.slice(0, 8) + "01";
    from = addDays(first, -weekday(first));
    const last = addDays(addDays(first, 32).slice(0, 8) + "01", -1);
    to = addDays(last, 6 - weekday(last));
  }

  const supabase = await db();
  let query = supabase.from("bookings").select(BOOKING_COLUMNS);
  if (view === "list") {
    // The list shows everything from the chosen date onwards; a search looks at all dates.
    if (!q) query = query.gte("appointment_date", day);
  } else {
    query = query.gte("appointment_date", from).lte("appointment_date", to);
  }
  if (sp.employee) query = query.eq("employee_id", sp.employee);
  if (sp.status) query = query.eq("status", sp.status);
  if (q) {
    const digits = q.replace(/\D/g, "");
    query = query.or([`name.ilike.%${q}%`, `phone.ilike.%${q}%`, ...(digits.length >= 3 ? [`phone.ilike.%${digits}%`] : [])].join(","));
  }
  const [{ data, error }, { count: pending }] = await Promise.all([
    query.order("appointment_date", { ascending: !q }).order("appointment_time", { ascending: !q }).limit(view === "list" ? 200 : 1000),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "Pending").gte("appointment_date", isoDate()),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map(toAppt);
  const on = (d: string) => rows.filter((r) => r.date === d);

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, view, date: day, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/admin/appointments?${p}`;
  };
  const step = view === "week" ? 7 : 1;
  const shift = (dir: number) =>
    view === "month" ? addDays(day.slice(0, 8) + "15", dir * 30).slice(0, 8) + "01" : addDays(day, dir * step);
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);

  const card = (r: Appt, compact?: boolean) => (
    <Link key={r.id} href={`/admin/appointments/${r.id}`} className={`block rounded-md border-l-4 px-2 py-1 text-xs hover:brightness-95 ${COLORS[r.status]}`}>
      <b>{time(r.starts_at)}</b> {r.name}
      {!compact && <span className="block text-slate-500">{r.service} · {r.employee ?? "Unassigned"}</span>}
    </Link>
  );

  return (
    <>
      <PageHeader title="Appointments" subtitle={view === "month" ? new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : view === "week" ? `${date(from)} – ${date(to)}` : date(day)}>
        {can(me, "appointments") && <Link href={`/admin/appointments/new?date=${day}`} className="btn btn-primary">New appointment</Link>}
      </PageHeader>

      {!!pending && (
        <Link href={`/admin/appointments?view=list&status=Pending&date=${isoDate()}`} className="card mb-4 block border-amber-200 bg-amber-50 text-sm font-medium text-amber-900">
          {pending} booking request{pending > 1 ? "s" : ""} waiting for a reply →
        </Link>
      )}

      <div className="card mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {["day", "week", "month", "list"].map((v) => (
            <Link key={v} href={href({ view: v })} className={`btn btn-sm capitalize ${v === view ? "btn-primary" : ""}`}>{v}</Link>
          ))}
          <span className="ml-auto flex gap-2">
            <Link href={href({ date: shift(-1) })} className="btn btn-sm">← Previous</Link>
            <Link href={href({ date: isoDate() })} className="btn btn-sm">Today</Link>
            <Link href={href({ date: shift(1) })} className="btn btn-sm">Next →</Link>
          </span>
        </div>
        <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]">
          <input type="hidden" name="view" value={view} />
          <input name="q" className="input" placeholder="Search customer name or phone" defaultValue={sp.q} aria-label="Search" />
          <input type="date" name="date" className="input" defaultValue={day} aria-label="Date" />
          <Select name="employee" defaultValue={sp.employee ?? ""} blank="All employees" options={await activeEmployees()} aria-label="Employee" />
          <Select name="status" defaultValue={sp.status ?? ""} blank="All statuses" options={APPOINTMENT_STATUS} aria-label="Status" />
          <button className="btn">Apply</button>
        </form>
      </div>

      {view === "month" ? (
        <div className="card overflow-x-auto p-2">
          <div className="grid min-w-[44rem] grid-cols-7 gap-px bg-slate-200">
            {WEEKDAYS.map((w) => <div key={w} className="bg-slate-50 py-1 text-center text-xs font-semibold text-slate-500">{w}</div>)}
            {days.map((d) => (
              <div key={d} className={`min-h-24 space-y-1 p-1 ${d.slice(0, 7) === day.slice(0, 7) ? "bg-white" : "bg-slate-50 text-slate-400"}`}>
                <Link href={href({ view: "day", date: d })} className={`inline-block rounded-full px-1.5 text-xs font-semibold ${d === isoDate() ? "bg-brand text-white" : ""}`}>{Number(d.slice(8))}</Link>
                {on(d).slice(0, 3).map((r) => card(r, true))}
                {on(d).length > 3 && <Link className="link block text-xs" href={href({ view: "day", date: d })}>+{on(d).length - 3} more</Link>}
              </div>
            ))}
          </div>
        </div>
      ) : view === "week" ? (
        <div className="grid gap-2 md:grid-cols-7">
          {days.map((d, i) => (
            <div key={d} className="card space-y-1 !p-2">
              <Link href={href({ view: "day", date: d })} className={`block text-center text-xs font-semibold ${d === isoDate() ? "text-brand" : "text-slate-500"}`}>{WEEKDAYS[i]} {Number(d.slice(8))}</Link>
              {on(d).map((r) => card(r))}
              {!on(d).length && <p className="py-2 text-center text-xs text-slate-300">—</p>}
            </div>
          ))}
        </div>
      ) : (
        <div className="card">
          {rows.length ? (
            <div className="table-wrap"><table className="table">
              <thead><tr>{view === "list" && <th>Date</th>}<th>Time</th><th>Customer</th><th>Phone</th><th>Services</th><th>Employee</th><th>Status</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  {view === "list" && <td>{date(r.starts_at)}</td>}
                  <td>{time(r.starts_at)} – {time(r.ends_at)}</td>
                  <td><Link className="link" href={`/admin/appointments/${r.id}`}>{r.name}</Link></td>
                  <td>{r.phone}</td>
                  <td>{r.service}</td>
                  <td>{r.employee ?? "Unassigned"}</td>
                  <td><Badge value={r.status} label={APPOINTMENT_STATUS[r.status]} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty>No appointments found.</Empty>}
        </div>
      )}
    </>
  );
}
