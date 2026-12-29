import { ActionForm } from "@/components/crm/action-form";
import { Field, Select } from "@/components/crm/ui";
import { activeBranches } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { isoDate } from "@/lib/crm/format";
import { saveEmployee } from "./actions";

export type StaffValues = {
  id?: string; code?: string; name?: string; phone?: string | null; email?: string | null; designation?: string | null;
  joining_date?: string | null; branch_id?: string | null; address?: string | null; salary?: number | null;
  profile_id?: string | null; takes_appointments?: boolean;
};

export async function StaffForm({ staff = {} }: { staff?: StaffValues }) {
  const supabase = await db();
  const { data: users } = await supabase.from("admin_members").select("user_id, email, full_name").order("email");
  return (
    <ActionForm action={saveEmployee.bind(null, staff.id ?? null)} submit="Save employee" className="card grid gap-4 sm:grid-cols-2">
      <Field label="Employee ID"><input className="input" value={staff.code ?? "Generated automatically"} disabled /></Field>
      <Field label="Employee Name *"><input name="name" className="input" defaultValue={staff.name} required /></Field>
      <Field label="Phone Number"><input name="phone" type="tel" className="input" defaultValue={staff.phone ?? ""} /></Field>
      <Field label="Email"><input name="email" type="email" className="input" defaultValue={staff.email ?? ""} /></Field>
      <Field label="Designation"><input name="designation" className="input" defaultValue={staff.designation ?? ""} placeholder="e.g. Senior Stylist" /></Field>
      <Field label="Joining Date"><input name="joining_date" type="date" className="input" defaultValue={staff.joining_date ?? isoDate()} /></Field>
      <Field label="Salary (optional)"><input name="salary" type="number" min="0" step="0.01" className="input" defaultValue={staff.salary ?? ""} /></Field>
      <Field label="Branch"><Select name="branch_id" blank="All branches" defaultValue={staff.branch_id ?? ""} options={await activeBranches()} /></Field>
      <Field label="Address" wide><input name="address" className="input" defaultValue={staff.address ?? ""} /></Field>
      <Field label="Login account (created under User Management)" wide>
        <Select name="profile_id" blank="No login" defaultValue={staff.profile_id ?? ""}
          options={(users ?? []).map((u) => ({ id: u.user_id, name: u.full_name ? `${u.full_name} (${u.email})` : u.email }))} />
      </Field>
      <label className="col-span-full flex items-center gap-2 text-sm">
        <input type="checkbox" name="takes_appointments" defaultChecked={staff.takes_appointments ?? true} />
        Takes appointments (each such employee adds one bookable place per time slot on the website)
      </label>
    </ActionForm>
  );
}
