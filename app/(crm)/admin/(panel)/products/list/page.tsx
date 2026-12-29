import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { money } from "@/lib/crm/format";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Empty, Field, PageHeader, Select } from "@/components/crm/ui";
import { saveRecord } from "../../records";

export const metadata = { title: "Product List" };

export default async function ProductList({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePerm("inventory");
  const { edit } = await searchParams;
  const supabase = await db();
  const [{ data: products }, { data: vendors }] = await Promise.all([
    supabase.from("products").select("*, vendors(name)").order("name"),
    supabase.from("vendors").select("id, name").eq("is_active", true).order("name"),
  ]);
  const editing = products?.find((p) => p.id === edit);
  return (
    <>
      <PageHeader title="Product List" />
      <section className="card mb-4">
        <h2 className="mb-3 font-semibold">{editing ? `Edit ${editing.name}` : "Add a product"}</h2>
        <ActionForm key={editing?.id ?? `new-${products?.length}`} action={saveRecord.bind(null, "product", editing?.id ?? null)} submit="Save product" className="grid gap-3 sm:grid-cols-4">
          <Field label="Product name *"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
          <Field label="Category"><input name="category" className="input" defaultValue={editing?.category ?? ""} /></Field>
          <Field label="Vendor"><Select name="vendor_id" blank="No vendor" defaultValue={editing?.vendor_id ?? ""} options={vendors ?? []} /></Field>
          <Field label="Unit *"><input name="unit" className="input" defaultValue={editing?.unit ?? "pcs"} required /></Field>
          <Field label="Purchase price (₹)"><input name="cost_price" type="number" min="0" step="0.01" className="input" defaultValue={editing?.cost_price ?? 0} /></Field>
          <Field label="Selling price (₹)"><input name="sale_price" type="number" min="0" step="0.01" className="input" defaultValue={editing?.sale_price ?? 0} /></Field>
          <Field label="Minimum stock"><input name="reorder_level" type="number" min="0" step="0.01" className="input" defaultValue={editing?.reorder_level ?? 0} /></Field>
          <Field label="Status"><Select name="is_active" defaultValue={String(editing?.is_active ?? true)} options={{ true: "Active", false: "Inactive" }} /></Field>
        </ActionForm>
        {editing && <Link href="/admin/products/list" className="link mt-2 inline-block text-sm">Cancel editing</Link>}
      </section>
      <section className="card">
        {products?.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Product</th><th>Category</th><th>Vendor</th><th>Purchase price</th><th>Selling price</th><th>Status</th><th /></tr></thead>
            <tbody>{products.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td><td>{p.category ?? "—"}</td><td>{p.vendors?.name ?? "—"}</td><td>{money(p.cost_price)}</td><td>{money(p.sale_price)}</td>
                <td><Badge value={p.is_active ? "active" : "inactive"} label={p.is_active ? "Active" : "Inactive"} /></td>
                <td><Link className="link" href={`/admin/products/list?edit=${p.id}`}>Edit</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No products yet.</Empty>}
      </section>
    </>
  );
}
