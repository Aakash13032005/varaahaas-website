import Link from "next/link";
import { can, requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, money, safeSearch } from "@/lib/crm/format";
import { PAYMENT_STATUS } from "@/lib/crm/constants";
import { Badge, Empty, PageHeader, Pager, Select } from "@/components/crm/ui";

export const metadata = { title: "Billing" };
const SIZE = 25;

export default async function Billing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePerm("billing");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = safeSearch(sp.q);
  const byNumber = /^[A-Za-z0-9]+-\d{4}/.test(q);
  const supabase = await db();
  let query = supabase.from("invoices").select(`*, customers${q && !byNumber ? "!inner" : ""}(name, phone)`, { count: "exact" });
  if (q && byNumber) query = query.ilike("invoice_number", `%${q}%`);
  else if (q) {
    const digits = q.replace(/\D/g, "");
    query = query.or([`name.ilike.%${q}%`, ...(digits.length >= 3 ? [`phone_normalized.ilike.%${digits}%`] : [])].join(","), { referencedTable: "customers" });
  }
  if (sp.from) query = query.gte("billing_date", sp.from);
  if (sp.to) query = query.lte("billing_date", sp.to);
  if (sp.status === "unpaid") query = query.gt("balance", 0).eq("is_void", false);
  else if (sp.status === "cancelled") query = query.eq("is_void", true);
  else if (sp.status) query = query.eq("status", sp.status).eq("is_void", false);
  const { data, count, error } = await query.order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader title="Billing">
        {can(me, "reports") && <Link href="/admin/reports/sales?report=sales_range" className="btn">Sales reports</Link>}
        <Link href="/admin/billing/new" className="btn btn-gold">New bill</Link>
      </PageHeader>
      <div className="card">
        <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]">
          <input name="q" className="input" placeholder="Invoice no., customer or phone" defaultValue={sp.q} aria-label="Search" />
          <input name="from" type="date" className="input" defaultValue={sp.from} aria-label="From date" />
          <input name="to" type="date" className="input" defaultValue={sp.to} aria-label="To date" />
          <Select name="status" defaultValue={sp.status ?? ""} blank="All statuses" options={{ ...PAYMENT_STATUS, unpaid: "Has balance", cancelled: "Cancelled" }} aria-label="Status" />
          <button className="btn">Search</button>
        </form>
        {data?.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Phone</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
            <tbody>{data.map((b) => (
              <tr key={b.id}>
                <td><Link className="link" href={`/admin/billing/${b.id}`}>{b.invoice_number}</Link></td>
                <td>{date(b.billing_date)}</td><td>{b.customers.name}</td><td>{b.customers.phone}</td>
                <td>{money(b.total)}</td><td>{money(b.amount_paid)}</td><td>{money(b.is_void ? 0 : b.balance)}</td>
                <td>{b.is_void ? <Badge value="cancelled" label="Cancelled" /> : <Badge value={b.status} label={PAYMENT_STATUS[b.status as keyof typeof PAYMENT_STATUS]} />}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No bills found.</Empty>}
        <Pager page={page} total={count ?? 0} size={SIZE} params={sp} />
      </div>
    </>
  );
}
