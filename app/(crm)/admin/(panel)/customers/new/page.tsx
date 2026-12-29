import { requirePerm } from "@/lib/crm/auth";
import { activeBranches } from "@/lib/crm/data";
import { PageHeader } from "@/components/crm/ui";
import { CustomerForm } from "../customer-form";

export const metadata = { title: "New customer" };

export default async function NewCustomer() {
  await requirePerm("customers");
  return (
    <>
      <PageHeader title="Add Customer" />
      <CustomerForm branches={await activeBranches()} />
    </>
  );
}
