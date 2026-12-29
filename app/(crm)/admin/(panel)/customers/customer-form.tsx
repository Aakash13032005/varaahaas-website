import { ActionForm } from "@/components/crm/action-form";
import { Field, Select } from "@/components/crm/ui";
import { isoDate } from "@/lib/crm/format";
import { saveCustomer } from "./actions";

export type Customer = Partial<Record<
  "id" | "code" | "name" | "phone" | "whatsapp" | "email" | "date_of_birth" | "gender" | "address" | "city" | "notes" | "registration_date" | "branch_id",
  string | null
>>;

export function CustomerForm({ customer = {}, branches }: { customer?: Customer; branches: { id: string; name: string }[] }) {
  const v = (k: keyof Customer) => customer[k] ?? "";
  return (
    <ActionForm action={saveCustomer.bind(null, customer.id ?? null)} submit="Save customer" className="card grid gap-4 sm:grid-cols-2">
      <Field label="Customer ID"><input className="input" value={customer.code ?? "Generated automatically"} disabled /></Field>
      <Field label="Customer Name *"><input name="name" className="input" defaultValue={v("name")} required /></Field>
      <Field label="Phone Number *"><input name="phone" type="tel" className="input" defaultValue={v("phone")} required /></Field>
      <Field label="WhatsApp Number"><input name="whatsapp" type="tel" className="input" defaultValue={v("whatsapp")} /></Field>
      <Field label="Email Address"><input name="email" type="email" className="input" defaultValue={v("email")} /></Field>
      <Field label="Date of Birth"><input name="date_of_birth" type="date" className="input" defaultValue={v("date_of_birth")} max={isoDate()} /></Field>
      <Field label="Gender"><Select name="gender" defaultValue={v("gender")} blank="—" options={["Female", "Male", "Other"]} /></Field>
      <Field label="Registration Date *"><input name="registration_date" type="date" className="input" defaultValue={customer.registration_date ?? isoDate()} required /></Field>
      <Field label="Area / City"><input name="city" className="input" defaultValue={v("city")} /></Field>
      {branches.length > 1 && <Field label="Branch"><Select name="branch_id" defaultValue={v("branch_id")} blank="My branch" options={branches} /></Field>}
      <Field label="Address" wide><textarea name="address" rows={2} className="input" defaultValue={v("address")} /></Field>
      <Field label="Customer Notes" wide><textarea name="notes" rows={3} className="input" defaultValue={v("notes")} placeholder="Preferences, allergies, etc." /></Field>
    </ActionForm>
  );
}
