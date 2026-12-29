import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { INVENTORY_TYPES } from "@/lib/crm/constants";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";
import { Movements, recentMovements } from "../products/movements";
import { StockForm } from "../products/stock-form";

export const metadata = { title: "Inventory Management" };

export default async function Inventory({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requirePerm("inventory");
  const { type: wanted } = await searchParams;
  const type = wanted && wanted in INVENTORY_TYPES ? wanted : undefined;
  const supabase = await db();
  const [{ data: products }, rows] = await Promise.all([
    supabase.from("products").select("id, name, stock, unit, reorder_level").eq("is_active", true).order("name"),
    recentMovements(type, 100),
  ]);
  const low = (products ?? []).filter((p) => Number(p.stock) <= Number(p.reorder_level));
  return (
    <>
      <PageHeader title="Inventory Management" subtitle="Low stock, corrections, sales and the full stock history.">
        <Link href="/admin/products" className="btn">Current stock</Link>
      </PageHeader>
      <section className="card mb-4">
        <h2 className="mb-3 font-semibold">Low stock</h2>
        {low.length ? (
          <ul className="flex flex-wrap gap-2 text-sm">
            {low.map((p) => <li key={p.id}><Badge value="cancelled" label={`${p.name}: ${Number(p.stock)} ${p.unit}`} /></li>)}
          </ul>
        ) : <Empty>Nothing is running low.</Empty>}
      </section>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <section className="card"><h2 className="mb-3 font-semibold">Correct the stock count</h2><StockForm type="adjustment" submit="Save correction" products={products ?? []} resetKey={rows[0]?.id} /></section>
        <section className="card"><h2 className="mb-3 font-semibold">Record a product sale</h2><StockForm type="sale" submit="Record sale" products={products ?? []} resetKey={rows[0]?.id} /></section>
      </div>
      <section className="card">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-semibold">Stock history</h2>
          <Link href="/admin/inventory" className={`btn btn-sm ${!type ? "btn-primary" : ""}`}>All</Link>
          {Object.entries(INVENTORY_TYPES).map(([key, label]) => (
            <Link key={key} href={`/admin/inventory?type=${key}`} className={`btn btn-sm ${type === key ? "btn-primary" : ""}`}>{label}</Link>
          ))}
        </div>
        <Movements rows={rows} />
      </section>
    </>
  );
}
