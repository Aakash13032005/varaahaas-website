import Link from "next/link";
import { can, requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, money, safeSearch } from "@/lib/crm/format";
import { Badge, Empty, PageHeader, Pager } from "@/components/crm/ui";

export const metadata = { title: "Customers" };
const SIZE = 25;

export default async function Customers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePerm("customers");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const supabase = await db();
  let query = supabase.from("customer_summaries").select("*", { count: "exact" });
  const q = safeSearch(sp.q);
  if (q) {
    const digits = q.replace(/\D/g, "");
    query = query.or([`name.ilike.%${q}%`, `code.ilike.%${q}%`, ...(digits.length >= 3 ? [`phone_normalized.ilike.%${digits}%`] : [])].join(","));
  }
  if (sp.from) query = query.gte("registration_date", sp.from);
  if (sp.to) query = query.lte("registration_date", sp.to);
  query = query.eq("is_active", sp.show !== "inactive");
  const { data, count, error } = await query.order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (error) throw new Error(error.message);
  const seesMoney = can(me, "billing", "reports");

  return (
    <>
      <PageHeader title="Customers">
        {can(me, "reports") && <>
          <Link href="/admin/reports/customers?report=customers_all" className="btn">Export list</Link>
          <Link href="/admin/reports/customers?report=customer_export" className="btn">Export transactions</Link>
        </>}
        <Link href="/admin/customers/new" className="btn btn-primary">Add customer</Link>
      </PageHeader>
      <div className="card">
        <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]">
          <input name="q" className="input" placeholder="Search name, phone or ID" defaultValue={sp.q} aria-label="Search" />
          <input name="from" type="date" className="input" defaultValue={sp.from} aria-label="Registered from" title="Registered from" />
          <input name="to" type="date" className="input" defaultValue={sp.to} aria-label="Registered to" title="Registered to" />
          <select name="show" className="input" defaultValue={sp.show ?? ""} aria-label="Status">
            <option value="">Active</option><option value="inactive">Deactivated</option>
          </select>
          <button className="btn">Search</button>
        </form>
        {data?.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Customer ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Registered</th><th>Visits</th><th>Total Spent</th><th>Last Visit</th><th>Actions</th></tr></thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id}>
                    <td className="text-slate-500">{c.code}</td>
                    <td><Link className="link" href={`/admin/customers/${c.id}`}>{c.name}</Link> {!c.is_active && <Badge value="inactive" label="Deactivated" />}</td>
                    <td>{c.phone}</td>
                    <td>{c.email ?? "—"}</td>
                    <td>{date(c.registration_date)}</td>
                    <td>{seesMoney || can(me, "appointments") ? c.total_visits : "—"}</td>
                    <td>{seesMoney ? money(c.total_spent) : "—"}</td>
                    <td>{date(c.last_visit)}</td>
                    <td className="space-x-3">
                      <Link className="link" href={`/admin/customers/${c.id}`}>View</Link>
                      <Link className="link" href={`/admin/customers/${c.id}/edit`}>Edit</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No customers found.</Empty>}
        <Pager page={page} total={count ?? 0} size={SIZE} params={sp} />
      </div>
    </>
  );
}
