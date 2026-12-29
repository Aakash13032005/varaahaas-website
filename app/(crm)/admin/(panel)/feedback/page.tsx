import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date } from "@/lib/crm/format";
import { ActionForm } from "@/components/crm/action-form";
import { CustomerPicker } from "@/components/crm/customer-picker";
import { Empty, Field, PageHeader, Pager, Select } from "@/components/crm/ui";
import { deleteRecord, saveRecord } from "../records";

export const metadata = { title: "Feedback" };
const SIZE = 25;

export default async function Feedback({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const me = await requirePerm("feedback");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const supabase = await db();
  const { data, count } = await supabase.from("feedbacks").select("*, customers(name, phone)", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  return (
    <>
      <PageHeader title="Customer Feedback" />
      <section className="card mb-4">
        <ActionForm key={count} action={saveRecord.bind(null, "feedback", null)} submit="Save feedback" className="grid gap-3 sm:grid-cols-2">
          <div><span className="label">Customer</span><CustomerPicker /></div>
          <Field label="Rating"><Select name="rating" defaultValue="5" options={{ 5: "★★★★★ Excellent", 4: "★★★★ Good", 3: "★★★ Average", 2: "★★ Poor", 1: "★ Very poor" }} /></Field>
          <Field label="Comments" wide><textarea name="comments" rows={2} className="input" /></Field>
        </ActionForm>
      </section>
      <section className="card">
        {data?.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {data.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div>
                  <b>{f.customers.name}</b> <span className="text-gold" aria-label={`${f.rating} out of 5`}>{"★".repeat(f.rating)}</span>
                  <span className="block text-xs text-slate-500">{date(f.feedback_date)} · {f.customers.phone}</span>
                  {f.comments && <p>{f.comments}</p>}
                </div>
                {me.isSuper && <ActionForm action={deleteRecord.bind(null, "feedback", f.id)} submit="Delete" buttonClass="btn btn-danger btn-sm" confirm="Delete this feedback?" />}
              </li>
            ))}
          </ul>
        ) : <Empty>No feedback recorded yet.</Empty>}
        <Pager page={page} total={count ?? 0} size={SIZE} params={{}} />
      </section>
    </>
  );
}
