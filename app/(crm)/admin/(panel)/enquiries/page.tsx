import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, isoDate, safeSearch } from "@/lib/crm/format";
import { ENQUIRY_STATUS } from "@/lib/crm/constants";
import { Badge, Empty, PageHeader, Pager, Select } from "@/components/crm/ui";

export const metadata = { title: "Enquiries" };
const SIZE = 25;
const OPEN = ["new", "pending", "follow_up"];

export default async function Enquiries({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePerm("enquiries");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await db();
  const today = isoDate();
  let query = supabase.from("enquiries").select("*, employees(name)", { count: "exact" });
  const q = safeSearch(sp.q);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,enquiry_for.ilike.%${q}%`);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.due) query = query.lte("follow_up_date", today).in("status", OPEN);
  const count_ = () => supabase.from("enquiries").select("id", { count: "exact", head: true });
  const [{ data, count, error }, total, converted, due] = await Promise.all([
    query.order("enquiry_date", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1),
    count_(), count_().eq("status", "converted"), count_().lte("follow_up_date", today).in("status", OPEN),
  ]);
  if (error) throw new Error(error.message);
  const rate = total.count ? Math.round(((converted.count ?? 0) / total.count) * 100) : 0;

  return (
    <>
      <PageHeader title="Enquiries" subtitle={`${converted.count ?? 0} of ${total.count ?? 0} converted (${rate}%)`}>
        <Link href="/admin/enquiries?due=1" className={`btn ${due.count ? "btn-gold" : ""}`}>Follow-ups due ({due.count ?? 0})</Link>
        <Link href="/admin/enquiries/new" className="btn btn-primary">Add enquiry</Link>
      </PageHeader>
      <div className="card">
        <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <input name="q" className="input" placeholder="Search name, phone or interest" defaultValue={sp.q} aria-label="Search" />
          <Select name="status" defaultValue={sp.status ?? ""} blank="All statuses" options={ENQUIRY_STATUS} aria-label="Status" />
          <button className="btn">Search</button>
        </form>
        {data?.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Date</th><th>Name</th><th>Phone</th><th>Enquiry for</th><th>Source</th><th>Assigned</th><th>Follow-up</th><th>Status</th></tr></thead>
            <tbody>{data.map((e) => (
              <tr key={e.id}>
                <td>{date(e.enquiry_date)}</td><td><Link className="link" href={`/admin/enquiries/${e.id}`}>{e.name}</Link></td><td>{e.phone}</td>
                <td>{e.enquiry_for ?? "—"}</td><td>{e.source ?? "—"}</td><td>{e.employees?.name ?? "—"}</td>
                <td className={e.follow_up_date && e.follow_up_date <= today && OPEN.includes(e.status) ? "font-semibold text-red-600" : ""}>{date(e.follow_up_date)}</td>
                <td><Badge value={e.status} label={ENQUIRY_STATUS[e.status as keyof typeof ENQUIRY_STATUS]} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No enquiries found.</Empty>}
        <Pager page={page} total={count ?? 0} size={SIZE} params={sp} />
      </div>
    </>
  );
}
