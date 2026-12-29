import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Empty, Field, PageHeader, Select } from "@/components/crm/ui";
import { saveRecord } from "../../records";

export const metadata = { title: "Product Vendors" };

export default async function Vendors({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePerm("inventory");
  const { edit } = await searchParams;
  const supabase = await db();
  const { data: vendors, error } = await supabase.from("vendors").select("*").order("name");
  if (error) throw new Error(error.message);
  const editing = vendors.find((v) => v.id === edit);
  return (
    <>
      <PageHeader title="Product Vendors" />
      <section className="card mb-4">
        <h2 className="mb-3 font-semibold">{editing ? `Edit ${editing.name}` : "Add a vendor"}</h2>
        <ActionForm key={editing?.id ?? `new-${vendors.length}`} action={saveRecord.bind(null, "vendor", editing?.id ?? null)} submit="Save vendor" className="grid gap-3 sm:grid-cols-3">
          <Field label="Vendor name *"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
          <Field label="Phone"><input name="phone" type="tel" className="input" defaultValue={editing?.phone ?? ""} /></Field>
          <Field label="Email"><input name="email" type="email" className="input" defaultValue={editing?.email ?? ""} /></Field>
          <Field label="Address"><input name="address" className="input" defaultValue={editing?.address ?? ""} /></Field>
          <Field label="Notes"><input name="notes" className="input" defaultValue={editing?.notes ?? ""} /></Field>
          <Field label="Status"><Select name="is_active" defaultValue={String(editing?.is_active ?? true)} options={{ true: "Active", false: "Inactive" }} /></Field>
        </ActionForm>
        {editing && <Link href="/admin/products/vendors" className="link mt-2 inline-block text-sm">Cancel editing</Link>}
      </section>
      <section className="card">
        {vendors.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Vendor</th><th>Phone</th><th>Email</th><th>Address</th><th>Status</th><th /></tr></thead>
            <tbody>{vendors.map((v) => (
              <tr key={v.id}>
                <td>{v.name}</td><td>{v.phone ?? "—"}</td><td>{v.email ?? "—"}</td><td>{v.address ?? "—"}</td>
                <td><Badge value={v.is_active ? "active" : "inactive"} label={v.is_active ? "Active" : "Inactive"} /></td>
                <td><Link className="link" href={`/admin/products/vendors?edit=${v.id}`}>Edit</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No vendors yet.</Empty>}
      </section>
    </>
  );
}
