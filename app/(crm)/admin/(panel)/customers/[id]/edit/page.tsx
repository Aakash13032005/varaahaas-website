import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/crm/auth";
import { activeBranches } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { PageHeader } from "@/components/crm/ui";
import { CustomerForm } from "../../customer-form";

export const metadata = { title: "Edit customer" };

export default async function EditCustomer({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm("customers");
  const { id } = await params;
  const supabase = await db();
  const { data } = await supabase.from("customers").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <>
      <PageHeader title={`Edit ${data.name}`} />
      <CustomerForm customer={data} branches={await activeBranches()} />
    </>
  );
}
