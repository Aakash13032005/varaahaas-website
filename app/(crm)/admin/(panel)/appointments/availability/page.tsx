import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date } from "@/lib/crm/format";
import { ActionForm } from "@/components/crm/action-form";
import { Empty, PageHeader, Select } from "@/components/crm/ui";
import { blockDate, saveDay, unblockDate } from "./actions";

export const metadata = { title: "Hours & Holidays" };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOTS = { "30": "30 min slots", "45": "45 min slots", "60": "60 min slots", "90": "90 min slots" };

export default async function Availability() {
  await requirePerm("appointments");
  const supabase = await db();
  const [{ data: hours, error }, { data: blocked }] = await Promise.all([
    supabase.from("business_hours").select("*").order("day_of_week"),
    supabase.from("blocked_dates").select("*").order("blocked_date"),
  ]);
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader title="Hours & Holidays" subtitle="These control which times customers can book on the website." />
      <section className="card mb-4 space-y-3">
        {hours?.map((d) => (
          <ActionForm key={`${d.day_of_week}-${d.is_open}-${d.open_time}-${d.close_time}-${d.slot_minutes}`} action={saveDay.bind(null, d.day_of_week)} submit="Save"
            className="border-line grid grid-cols-2 items-center gap-2 border-b pb-3 sm:grid-cols-[7rem_8rem_1fr_1fr_10rem_auto] [&>div:last-child]:col-span-1" buttonClass="btn btn-sm">
            <b className="text-sm">{DAYS[d.day_of_week]}</b>
            <Select name="is_open" defaultValue={d.is_open ? "yes" : "no"} options={{ yes: "Open", no: "Closed" }} aria-label={`${DAYS[d.day_of_week]} open or closed`} />
            <input type="time" name="open_time" className="input" defaultValue={d.open_time.slice(0, 5)} aria-label="Opening time" required />
            <input type="time" name="close_time" className="input" defaultValue={d.close_time.slice(0, 5)} aria-label="Closing time" required />
            <Select name="slot_minutes" defaultValue={String(d.slot_minutes)} options={SLOTS} aria-label="Slot length" />
          </ActionForm>
        ))}
      </section>

      <section className="card">
        <h2 className="font-semibold">Blocked dates and holidays</h2>
        <p className="mb-3 text-sm text-slate-500">Customers see no appointment times on these dates.</p>
        <ActionForm action={blockDate} submit="Block date" className="mb-4 grid gap-2 sm:grid-cols-2">
          <input type="date" name="blocked_date" className="input" aria-label="Date to block" required />
          <input name="reason" className="input" placeholder="Reason (optional)" aria-label="Reason" />
        </ActionForm>
        {blocked?.length ? (
          <ul className="space-y-2">
            {blocked.map((b) => (
              <li key={b.id} className="border-line flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span><b>{date(b.blocked_date)}</b> · {b.reason || "Unavailable"}</span>
                <ActionForm action={unblockDate.bind(null, b.id)} submit="Remove" buttonClass="btn btn-sm btn-danger" confirm={`Open ${date(b.blocked_date)} for bookings again?`} />
              </li>
            ))}
          </ul>
        ) : <Empty>No blocked dates.</Empty>}
      </section>
    </>
  );
}
