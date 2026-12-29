import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date, time } from "@/lib/crm/format";
import { ENQUIRY_STATUS } from "@/lib/crm/constants";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, PageHeader } from "@/components/crm/ui";
import { convertEnquiry, deleteRecord } from "../../records";
import { EnquiryForm } from "../enquiry-form";

export const metadata = { title: "Enquiry" };

export default async function Enquiry({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("enquiries");
  const { id } = await params;
  const supabase = await db();
  const [{ data: e }, { data: history }] = await Promise.all([
    supabase.from("enquiries").select("*").eq("id", id).maybeSingle(),
    supabase.from("enquiry_history").select("*").eq("enquiry_id", id).order("id", { ascending: false }),
  ]);
  if (!e) notFound();
  return (
    <>
      <PageHeader title={e.name} subtitle={e.phone}>
        <Link href="/admin/enquiries" className="btn">All enquiries</Link>
        {e.customer_id && can(me, "customers") && <Link href={`/admin/customers/${e.customer_id}`} className="btn btn-primary">View customer</Link>}
      </PageHeader>
      {!e.customer_id && can(me, "customers") && (
        <div className="mb-4"><ActionForm action={convertEnquiry.bind(null, id)} submit="Convert to customer" buttonClass="btn btn-gold" /></div>
      )}
      <EnquiryForm key={e.status} enquiry={e} />
      <section className="card mt-4">
        <h2 className="mb-3 font-semibold text-navy">History</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {history?.map((h) => (
            <li key={h.id} className="py-2">
              <Badge value={h.status} label={ENQUIRY_STATUS[h.status as keyof typeof ENQUIRY_STATUS]} />
              <span className="ml-2 text-slate-500">{date(h.created_at)} {time(h.created_at)} · {h.changed_by ?? "System"}{h.follow_up_date && ` · follow up ${date(h.follow_up_date)}`}</span>
              {h.notes && <p>{h.notes}</p>}
            </li>
          ))}
        </ul>
      </section>
      {me.isSuper && <div className="mt-4"><ActionForm action={deleteRecord.bind(null, "enquiry", id)} submit="Delete enquiry" buttonClass="btn btn-danger" confirm="Delete this enquiry permanently?" /></div>}
    </>
  );
}
