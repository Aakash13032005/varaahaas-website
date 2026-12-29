import Link from "next/link";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Field, PageHeader, Select } from "@/components/crm/ui";
import { saveRecord } from "../records";

export const metadata = { title: "Branches" };

export default async function Branches({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requireSuper();
  const { edit } = await searchParams;
  const supabase = await db();
  const { data } = await supabase.from("branches").select("*").order("created_at");
  const editing = data?.find((b) => b.id === edit);
  return (
    <>
      <PageHeader title="Branches" />
      <section className="card mb-4">
        <ActionForm key={editing?.id ?? `new-${data?.length}`} action={saveRecord.bind(null, "branch", editing?.id ?? null)} submit={editing ? "Save branch" : "Add branch"} className="grid gap-3 sm:grid-cols-2">
          <Field label="Branch name"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
          <Field label="Phone"><input name="phone" className="input" defaultValue={editing?.phone ?? ""} /></Field>
          <Field label="Address"><input name="address" className="input" defaultValue={editing?.address ?? ""} /></Field>
          <Field label="Status"><Select name="is_active" defaultValue={String(editing?.is_active ?? true)} options={{ true: "Active", false: "Inactive" }} /></Field>
        </ActionForm>
        {editing && <Link href="/admin/branches" className="link mt-2 inline-block text-sm">Cancel editing</Link>}
      </section>
      <section className="card">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th>Status</th><th /></tr></thead>
          <tbody>{data?.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td><td>{b.phone ?? "—"}</td><td>{b.address ?? "—"}</td>
              <td><Badge value={b.is_active ? "active" : "inactive"} label={b.is_active ? "Active" : "Inactive"} /></td>
              <td><Link className="link" href={`/admin/branches?edit=${b.id}`}>Edit</Link></td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>
    </>
  );
}
