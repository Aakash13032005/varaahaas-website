import { requirePerm } from "@/lib/crm/auth";
import { activeBranches, activeEmployees, activeServices } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { isoDate } from "@/lib/crm/format";
import { PageHeader } from "@/components/crm/ui";
import { AppointmentForm } from "../appointment-form";

export const metadata = { title: "New appointment" };

export default async function NewAppointment({ searchParams }: { searchParams: Promise<{ customer?: string; date?: string }> }) {
  await requirePerm("appointments");
  const sp = await searchParams;
  const supabase = await db();
  const customer = sp.customer
    ? (await supabase.from("customers").select("id, name, phone").eq("id", sp.customer).maybeSingle()).data
    : null;
  return (
    <>
      <PageHeader title="Create Appointment" />
      <AppointmentForm
        values={{ customer, date: sp.date ?? isoDate(), time: "", employee_id: "", branch_id: "", status: "Accepted", discount: 0, notes: "", services: [] }}
        services={await activeServices()} employees={await activeEmployees()} branches={await activeBranches()}
      />
    </>
  );
}
