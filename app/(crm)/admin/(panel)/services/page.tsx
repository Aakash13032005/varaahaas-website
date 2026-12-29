import Link from "next/link";
import { requireUser } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { money, safeSearch } from "@/lib/crm/format";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Empty, Field, PageHeader, Select } from "@/components/crm/ui";
import { deleteRecord, saveRecord } from "../records";

export const metadata = { title: "Services & Prices" };

export default async function Services({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const supabase = await db();
  let query = supabase.from("services").select("*, service_categories(name)").order("name");
  if (safeSearch(sp.q)) query = query.ilike("name", `%${safeSearch(sp.q)}%`);
  if (sp.category) query = query.eq("category_id", sp.category);
  const [{ data: services }, { data: categories }] = await Promise.all([query, supabase.from("service_categories").select("*").order("name")]);
  const editing = me.isSuper ? services?.find((s) => s.id === sp.edit) : undefined;
  const editingCategory = me.isSuper ? categories?.find((c) => c.id === sp.cat) : undefined;

  return (
    <>
      <PageHeader title="Services & Prices" subtitle={me.isSuper ? "Prices set here fill in automatically on bills." : "Only the Super Admin can change services and prices."} />
      {me.isSuper && (
        <section className="card mb-4">
          <h2 className="mb-3 font-semibold text-navy">{editing ? `Edit ${editing.name}` : "Add a service"}</h2>
          <ActionForm key={editing?.id ?? "new"} action={saveRecord.bind(null, "service", editing?.id ?? null)} submit={editing ? "Save service" : "Add service"} className="grid gap-3 sm:grid-cols-4">
            <Field label="Service Name"><input name="name" className="input" defaultValue={editing?.name} required /></Field>
            <Field label="Category"><Select name="category_id" blank="Select category" defaultValue={editing?.category_id ?? ""} options={categories ?? []} required /></Field>
            <Field label="Standard Price (₹)"><input name="price" type="number" min="0" step="0.01" className="input" defaultValue={editing?.price} required /></Field>
            <Field label="Duration (minutes)"><input name="duration_minutes" type="number" min="5" max="720" step="5" className="input" defaultValue={editing?.duration_minutes ?? 30} required /></Field>
            <Field label="Description" wide><input name="description" className="input" defaultValue={editing?.description ?? ""} /></Field>
            <Field label="Status"><Select name="is_active" defaultValue={String(editing?.is_active ?? true)} options={{ true: "Active", false: "Inactive" }} /></Field>
          </ActionForm>
          {editing && <Link href="/admin/services" className="link mt-2 inline-block text-sm">Cancel editing</Link>}
        </section>
      )}

      {me.isSuper && services?.some((s) => s.needs_review) && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Services marked <b>Check price</b> were copied from the website. Open each one, confirm the price and duration, and save it.
        </p>
      )}
      <section className="card">
        <form className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <input name="q" className="input" placeholder="Search services" defaultValue={sp.q} aria-label="Search services" />
          <Select name="category" blank="All categories" defaultValue={sp.category ?? ""} options={categories ?? []} aria-label="Filter by category" />
          <button className="btn">Search</button>
        </form>
        {services?.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Service</th><th>Category</th><th>Price</th><th>Duration</th><th>Status</th>{me.isSuper && <th />}</tr></thead>
            <tbody>{services.map((s) => (
              <tr key={s.id}>
                <td><b className="font-medium">{s.name}</b>{s.description && <span className="block max-w-xs truncate text-xs text-slate-400">{s.description}</span>}</td>
                <td>{s.service_categories.name}</td><td>{money(s.price)}</td><td>{s.duration_minutes} min</td>
                <td><Badge value={s.is_active ? "active" : "inactive"} label={s.is_active ? "Active" : "Inactive"} /> {s.needs_review && <Badge value="pending" label="Check price" />}</td>
                {me.isSuper && <td><Link className="link" href={`/admin/services?edit=${s.id}`}>Edit</Link></td>}
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No services found.</Empty>}
      </section>

      {me.isSuper && (
        <section className="card mt-4">
          <h2 className="mb-3 font-semibold text-navy">Service categories</h2>
          <ActionForm key={editingCategory?.id ?? "new-cat"} action={saveRecord.bind(null, "category", editingCategory?.id ?? null)} submit={editingCategory ? "Rename category" : "Add category"} className="mb-3 flex flex-wrap items-start gap-2">
            <input name="name" className="input max-w-xs" placeholder="Category name" defaultValue={editingCategory?.name} aria-label="Category name" required />
          </ActionForm>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories?.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                <span>{c.name}</span>
                <span className="flex items-center gap-2">
                  <Link className="link text-xs" href={`/admin/services?cat=${c.id}`}>Rename</Link>
                  <ActionForm action={deleteRecord.bind(null, "category", c.id)} submit="Delete" buttonClass="btn btn-danger btn-sm" confirm={`Delete the category "${c.name}"?`} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
