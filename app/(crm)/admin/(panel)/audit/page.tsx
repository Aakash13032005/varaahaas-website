import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, safeSearch, time } from "@/lib/crm/format";
import { Empty, PageHeader, Pager } from "@/components/crm/ui";

export const metadata = { title: "Audit Logs" };
const SIZE = 50;
const VERB: Record<string, string> = { insert: "Created", update: "Changed", delete: "Deleted" };
type Details = Record<string, unknown> & { old?: Record<string, unknown>; new?: Record<string, unknown> };

/** Updates list only the changed fields. Entries written by the previous admin page are shown as stored. */
function describe(details: Details | null) {
  if (!details) return "";
  const { old: before, new: after, ...rest } = details;
  if (before && after) {
    return Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
      .map((k) => `${k.replace(/_/g, " ")}: ${JSON.stringify(before[k] ?? null)} → ${JSON.stringify(after[k] ?? null)}`).join("; ");
  }
  const row = after ?? before;
  const shown = row
    ? ["invoice_number", "name", "full_name", "email", "service_name", "service", "amount", "total"].filter((k) => row[k] != null).map((k) => [k, row[k]])
    : Object.entries(rest);
  return shown.map(([k, v]) => `${String(k).replace(/_/g, " ")}: ${v}`).join(", ");
}

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuper();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await db();
  let query = supabase.from("admin_audit_log").select("*", { count: "exact" });
  const q = safeSearch(sp.q);
  if (q) query = query.or(`actor_email.ilike.%${q}%,target_type.ilike.%${q}%,action.ilike.%${q}%`);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="Audit Logs" subtitle="Who changed what." />
      <div className="card">
        <form className="mb-3 flex gap-2">
          <input name="q" className="input max-w-sm" placeholder="Search by email, area or action" defaultValue={sp.q} aria-label="Search" />
          <button className="btn">Search</button>
        </form>
        {data.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Area</th><th>Details</th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}>
                <td>{date(l.created_at)} {time(l.created_at)}</td><td>{l.actor_email ?? "Website / system"}</td>
                <td>{VERB[l.action] ?? l.action.replace(/_/g, " ")}</td>
                <td>{(l.target_type ?? "").replace(/_/g, " ")}</td>
                <td className="max-w-md truncate text-xs text-slate-500" title={describe(l.details)}>{describe(l.details)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty />}
        <Pager page={page} total={count ?? 0} size={SIZE} params={sp} />
      </div>
    </>
  );
}
