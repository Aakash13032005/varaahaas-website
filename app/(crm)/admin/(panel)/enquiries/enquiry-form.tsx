import { ActionForm } from "@/components/crm/action-form";
import { Field, Select } from "@/components/crm/ui";
import { activeEmployees } from "@/lib/crm/data";
import { ENQUIRY_SOURCES, ENQUIRY_STATUS } from "@/lib/crm/constants";
import { isoDate } from "@/lib/crm/format";
import { saveRecord } from "../records";

export async function EnquiryForm({ enquiry }: { enquiry?: Record<string, string | null> }) {
  const v = (k: string) => enquiry?.[k] ?? "";
  return (
    <ActionForm action={saveRecord.bind(null, "enquiry", enquiry?.id ?? null)} submit="Save enquiry" className="card grid gap-4 sm:grid-cols-2">
      <Field label="Customer Name *"><input name="name" className="input" defaultValue={v("name")} required /></Field>
      <Field label="Contact Number *"><input name="phone" type="tel" className="input" defaultValue={v("phone")} required /></Field>
      <Field label="Email"><input name="email" type="email" className="input" defaultValue={v("email")} /></Field>
      <Field label="Enquiry Date *"><input name="enquiry_date" type="date" className="input" defaultValue={enquiry?.enquiry_date ?? isoDate()} required /></Field>
      <Field label="Enquiry For"><input name="enquiry_for" className="input" defaultValue={v("enquiry_for")} placeholder="e.g. Bridal package" /></Field>
      <Field label="Enquiry Type"><input name="enquiry_type" className="input" defaultValue={v("enquiry_type")} placeholder="e.g. Price, Booking" /></Field>
      <Field label="Source of Enquiry"><Select name="source" blank="—" defaultValue={v("source")} options={ENQUIRY_SOURCES} /></Field>
      <Field label="Assigned Employee"><Select name="assigned_employee_id" blank="—" defaultValue={v("assigned_employee_id")} options={await activeEmployees()} /></Field>
      <Field label="Follow-up Date"><input name="follow_up_date" type="date" className="input" defaultValue={v("follow_up_date")} /></Field>
      <Field label="Enquiry Status"><Select name="status" defaultValue={enquiry?.status ?? "new"} options={ENQUIRY_STATUS} /></Field>
      <Field label="Address" wide><input name="address" className="input" defaultValue={v("address")} /></Field>
      <Field label="Response / Notes" wide><textarea name="notes" rows={3} className="input" defaultValue={v("notes")} /></Field>
    </ActionForm>
  );
}
