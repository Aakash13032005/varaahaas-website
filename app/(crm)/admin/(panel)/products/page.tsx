import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { money, safeSearch } from "@/lib/crm/format";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";

export const metadata = { title: "Current Stock" };

export default async function CurrentStock({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePerm("inventory");
  const q = safeSearch((await searchParams).q);
  const supabase = await db();
  let query = supabase.from("products").select("*, vendors(name)").eq("is_active", true).order("name");
  if (q) query = query.or(`name.ilike.%${q}%,category.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const low = data.filter((p) => Number(p.stock) <= Number(p.reorder_level));
  const value = data.reduce((s, p) => s + Number(p.stock) * Number(p.cost_price), 0);

  return (
    <>
      <PageHeader title="Current Stock" subtitle={`${data.length} products · stock value ${money(value)} · ${low.length} low`}>
        <Link href="/admin/products/add-stock" className="btn btn-primary">Add stock</Link>
      </PageHeader>
      <div className="card">
        <form className="mb-3 flex gap-2">
          <input name="q" className="input max-w-sm" placeholder="Search product or category" defaultValue={q} aria-label="Search" />
          <button className="btn">Search</button>
        </form>
        {data.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Product</th><th>Category</th><th>Vendor</th><th>Stock</th><th>Minimum</th><th>Purchase price</th><th>Selling price</th></tr></thead>
            <tbody>{data.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td><td>{p.category ?? "—"}</td><td>{p.vendors?.name ?? "—"}</td>
                <td><b>{Number(p.stock)}</b> {p.unit} {Number(p.stock) <= Number(p.reorder_level) && <Badge value="cancelled" label="Low stock" />}</td>
                <td>{Number(p.reorder_level)}</td><td>{money(p.cost_price)}</td><td>{money(p.sale_price)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No products yet. Add them under Product List.</Empty>}
      </div>
    </>
  );
}
