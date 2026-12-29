import Link from "next/link";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, isoDate, money } from "@/lib/crm/format";
import { PAYMENT_METHODS } from "@/lib/crm/constants";
import { ActionForm } from "@/components/crm/action-form";
import { Empty, Field, PageHeader, Select } from "@/components/crm/ui";
import { deleteRecord, saveRecord } from "../records";

export const metadata = { title: "Expenses" };
const CATEGORIES = ["Rent", "Electricity", "Salaries", "Products", "Maintenance", "Marketing", "Other"];

export default async function Expenses({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requirePerm("expenses");
  const sp = await searchParams;
  const from = sp.from || isoDate().slice(0, 8) + "01";
  const to = sp.to || isoDate();
  const supabase = await db();
  const { data } = await supabase.from("expenses").select("*").gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false }).limit(1000);
  const editing = data?.find((e) => e.id === sp.edit);
  const total = (data ?? []).reduce((s, e) => s + Number(e.amount), 0);
  return (
    <>
      <PageHeader title="Expenses" subtitle={`${date(from)} – ${date(to)} · Total ${money(total)}`} />
      <section className="card mb-4">
        <ActionForm key={editing?.id ?? `new-${data?.length}`} action={saveRecord.bind(null, "expense", editing?.id ?? null)} submit={editing ? "Save expense" : "Add expense"} className="grid gap-3 sm:grid-cols-3">
          <Field label="Date"><input name="expense_date" type="date" className="input" defaultValue={editing?.expense_date ?? isoDate()} required /></Field>
          <Field label="Category"><input name="category" list="expense-categories" className="input" defaultValue={editing?.category} required /></Field>
          <Field label="Amount (₹)"><input name="amount" type="number" min="0.01" step="0.01" className="input" defaultValue={editing?.amount} required /></Field>
          <Field label="Paid by"><Select name="method" defaultValue={editing?.method ?? "cash"} options={PAYMENT_METHODS} /></Field>
          <Field label="Description"><input name="description" className="input" defaultValue={editing?.description ?? ""} /></Field>
        </ActionForm>
        <datalist id="expense-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        {editing && <Link href="/admin/expenses" className="link mt-2 inline-block text-sm">Cancel editing</Link>}
      </section>
      <section className="card">
        <form className="mb-3 flex flex-wrap gap-2">
          <input type="date" name="from" className="input w-auto!" defaultValue={from} aria-label="From" />
          <input type="date" name="to" className="input w-auto!" defaultValue={to} aria-label="To" />
          <button className="btn">Show</button>
        </form>
        {data?.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid by</th><th>Amount</th><th /></tr></thead>
            <tbody>{data.map((e) => (
              <tr key={e.id}>
                <td>{date(e.expense_date)}</td><td>{e.category}</td><td>{e.description ?? "—"}</td>
                <td>{PAYMENT_METHODS[e.method as keyof typeof PAYMENT_METHODS]}</td><td>{money(e.amount)}</td>
                <td className="flex items-center gap-3">
                  <Link className="link" href={`/admin/expenses?edit=${e.id}&from=${from}&to=${to}`}>Edit</Link>
                  {me.isSuper && <ActionForm action={deleteRecord.bind(null, "expense", e.id)} submit="Delete" buttonClass="btn btn-danger btn-sm" confirm="Delete this expense?" />}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No expenses in this period.</Empty>}
      </section>
    </>
  );
}
