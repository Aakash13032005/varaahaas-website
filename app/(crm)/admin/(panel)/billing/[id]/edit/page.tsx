import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/crm/auth";
import { activeEmployees, activeServices } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { PageHeader } from "@/components/crm/ui";
import { BillForm } from "../../bill-form";
import { editBill } from "../../actions";

export const metadata = { title: "Edit bill" };

export default async function EditBill({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("billing.edit");
  const { id } = await params;
  const supabase = await db();
  const { data: b } = await supabase.from("invoices").select("*, invoice_items(*)").eq("id", id).eq("is_void", false).maybeSingle();
  if (!b) notFound();
  const items = [...b.invoice_items].sort((x, y) => x.position - y.position);
  return (
    <>
      <PageHeader title={`Edit ${b.invoice_number}`} subtitle="Changes are recorded in the activity log." />
      <BillForm
        editing action={editBill.bind(null, id)} services={await activeServices()} employees={await activeEmployees()}
        values={{
          items: items.map((i) => ({ service_id: i.service_id, employee_id: i.employee_id ?? "", quantity: i.quantity, unit_price: Number(i.unit_price), discount: Number(i.discount) })),
          discount: Number(b.bill_discount), tax_rate: Number(b.tax_rate), notes: b.notes ?? "", billing_date: b.billing_date,
        }}
      />
    </>
  );
}
