import { Field, Select } from "@/components/crm/ui";
import { PERMISSIONS } from "@/lib/crm/constants";

export function UserFields({ user, branches }: {
  user?: { full_name: string; username: string | null; role: string; branch_id: string | null; permissions: string[] };
  branches: { id: string; name: string }[];
}) {
  const permissions = user?.permissions ?? ["customers", "appointments", "billing", "enquiries", "feedback"];
  return (
    <>
      <Field label="Name"><input name="full_name" className="input" defaultValue={user?.full_name} /></Field>
      <Field label="Username (optional)"><input name="username" className="input" defaultValue={user?.username ?? ""} autoComplete="off" /></Field>
      <Field label="Role"><Select name="role" defaultValue={user?.role ?? "staff"} options={{ staff: "Admin / Employee", owner: "Super Admin" }} /></Field>
      <Field label="Branch"><Select name="branch_id" blank="All branches" defaultValue={user?.branch_id ?? ""} options={branches} /></Field>
      <fieldset className="col-span-full">
        <legend className="label">Permissions (a Super Admin always has all of them)</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(PERMISSIONS).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="permissions" value={key} defaultChecked={permissions.includes(key)} /> {label}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
