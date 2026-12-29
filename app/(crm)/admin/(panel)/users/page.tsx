import Link from "next/link";
import { requireSuper } from "@/lib/crm/auth";
import { activeBranches } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Field, PageHeader } from "@/components/crm/ui";
import { addUser } from "./actions";
import { UserFields } from "./user-fields";

export const metadata = { title: "User Management" };

export default async function Users() {
  await requireSuper();
  const supabase = await db();
  const { data, error } = await supabase.from("admin_members").select("*, branches(name)").order("email");
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="User Management" subtitle="Who can sign in to this admin panel, and what each person may do." />
      <div className="card mb-4">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Email</th><th>Name</th><th>Username</th><th>Role</th><th>Branch</th><th>Status</th></tr></thead>
          <tbody>{data.map((u) => (
            <tr key={u.user_id}>
              <td><Link className="link" href={`/admin/users/${u.user_id}`}>{u.email}</Link></td>
              <td>{u.full_name || "—"}</td><td>{u.username ?? "—"}</td>
              <td>{u.role === "owner" ? "Super Admin" : "Admin / Employee"}</td><td>{u.branches?.name ?? "All"}</td>
              <td><Badge value={u.active ? "active" : "inactive"} label={u.active ? "Active" : "Deactivated"} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      <h2 className="mb-2 font-semibold">Add a user</h2>
      <ActionForm action={addUser} submit="Add user" className="card grid gap-4 sm:grid-cols-2">
        <Field label="Email *"><input name="email" type="email" className="input" required /></Field>
        <Field label="Password (only for a brand new login)"><input name="password" type="password" className="input" autoComplete="new-password" minLength={8} /></Field>
        <UserFields branches={await activeBranches()} />
      </ActionForm>
    </>
  );
}
