import { requirePerm } from "@/lib/crm/auth";
import { activeBranches, activeEmployees, activeServices } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { isoDate } from "@/lib/crm/format";
import { PageHeader } from "@/components/crm/ui";
import { BillForm, type BillValues } from "../bill-form";
import { createBill } from "../actions";

export const metadata = { title: "New bill" };

export default async function NewBill({ searchParams }: { searchParams: Promise<{ customer?: string; appointment?: string }> }) {
  await requirePerm("billing");
  const sp = await searchParams;
  const supabase = await db();
  const [{ data: settings }, services, employees, branches] = await Promise.all([
    supabase.from("app_settings").select("default_tax_rate").single(), activeServices(), activeEmployees(), activeBranches(),
  ]);
  const values: BillValues = { items: [], discount: 0, tax_rate: Number(settings?.default_tax_rate ?? 0), notes: "", billing_date: isoDate() };

  if (sp.appointment) {
    const { data: a } = await supabase.from("bookings")
      .select("id, discount, employee_id, customers(id, name, phone), appointment_services(service_id, price, position)")
      .eq("id", sp.appointment).maybeSingle();
    if (a) {
      values.appointment_id = a.id;
      values.customer = a.customers as unknown as BillValues["customer"];
      values.discount = Number(a.discount);
      values.items = [...a.appointment_services].sort((x, y) => x.position - y.position)
        .map((s) => ({ service_id: s.service_id, employee_id: a.employee_id ?? "", quantity: 1, unit_price: Number(s.price), discount: 0 }));
    }
  } else if (sp.customer) {
    values.customer = (await supabase.from("customers").select("id, name, phone").eq("id", sp.customer).maybeSingle()).data;
  }

  return (
    <>
      <PageHeader title="Generate New Bill" subtitle="The invoice number is created automatically." />
      <BillForm action={createBill} values={values} services={services} employees={employees} branches={branches} />
    </>
  );
}
