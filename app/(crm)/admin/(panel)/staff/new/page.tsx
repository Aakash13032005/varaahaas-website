import { requireSuper } from "@/lib/crm/auth";
import { PageHeader } from "@/components/crm/ui";
import { StaffForm } from "../staff-form";

export const metadata = { title: "New employee" };

export default async function NewStaff() {
  await requireSuper();
  return (
    <>
      <PageHeader title="Add Employee" />
      <StaffForm />
    </>
  );
}
