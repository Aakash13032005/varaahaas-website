import { requirePerm } from "@/lib/crm/auth";
import { PageHeader } from "@/components/crm/ui";
import { EnquiryForm } from "../enquiry-form";

export const metadata = { title: "New enquiry" };

export default async function NewEnquiry() {
  await requirePerm("enquiries");
  return (
    <>
      <PageHeader title="Add Enquiry" />
      <EnquiryForm />
    </>
  );
}
