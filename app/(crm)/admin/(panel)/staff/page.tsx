import Link from "next/link";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { date } from "@/lib/crm/format";
import { Badge, Empty, PageHeader } from "@/components/crm/ui";

export const metadata = { title: "Staff" };

export default async function Staff() {
  await requireSuper();
  const supabase = await db();
  const { data, error } = await supabase.from("employees").select("*, branches(name), admin_members(email, username)").order("code");
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="Staff">
        <Link href="/admin/reports/employees" className="btn">Performance report</Link>
        <Link href="/admin/staff/new" className="btn btn-primary">Add employee</Link>
      </PageHeader>
      <div className="card">
        {data.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>ID</th><th>Name</th><th>Designation</th><th>Phone</th><th>Branch</th><th>Joined</th><th>Login</th><th>Status</th></tr></thead>
            <tbody>{data.map((e) => (
              <tr key={e.id}>
                <td className="text-slate-500">{e.code}</td><td><Link className="link" href={`/admin/staff/${e.id}`}>{e.name}</Link></td>
                <td>{e.designation ?? "—"}</td><td>{e.phone ?? "—"}</td><td>{e.branches?.name ?? "All"}</td><td>{date(e.joining_date)}</td>
                <td>{e.profile_id ? e.admin_members?.username ?? e.admin_members?.email : "No login"}</td>
                <td><Badge value={e.is_active ? "active" : "inactive"} label={e.is_active ? "Active" : "Deactivated"} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>No employees yet. Add your first employee.</Empty>}
      </div>
    </>
  );
}
