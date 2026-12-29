import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuper } from "@/lib/crm/auth";
import { activeBranches } from "@/lib/crm/data";
import { db } from "@/lib/crm/supabase/server";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, Field, PageHeader } from "@/components/crm/ui";
import { removeUser, setUserActive, updateUser } from "../actions";
import { UserFields } from "../user-fields";

export const metadata = { title: "User" };

export default async function User({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireSuper();
  const { id } = await params;
  const supabase = await db();
  const { data: u } = await supabase.from("admin_members").select("*").eq("user_id", id).maybeSingle();
  if (!u) notFound();
  return (
    <>
      <PageHeader title={u.full_name || u.email} subtitle={u.email}>
        <Link href="/admin/users" className="btn">All users</Link>
      </PageHeader>
      <p className="mb-3"><Badge value={u.active ? "active" : "inactive"} label={u.active ? "Active" : "Deactivated"} /></p>
      <ActionForm action={updateUser.bind(null, id)} submit="Save user" className="card grid gap-4 sm:grid-cols-2">
        <UserFields user={u} branches={await activeBranches()} />
        <Field label="New password (leave empty to keep)"><input name="password" type="password" className="input" autoComplete="new-password" minLength={8} /></Field>
      </ActionForm>
      {id !== me.id && (
        <div className="mt-4 flex flex-wrap gap-3">
          <ActionForm action={setUserActive.bind(null, id, !u.active)} submit={u.active ? "Deactivate account" : "Activate account"}
            buttonClass={`btn btn-sm ${u.active ? "btn-danger" : "btn-primary"}`} confirm={u.active ? `Deactivate ${u.email}? They lose access immediately.` : undefined} />
          <ActionForm action={removeUser.bind(null, id)} submit="Remove admin access" buttonClass="btn btn-sm btn-danger"
            confirm={`Remove ${u.email} from the admin panel?`} />
        </div>
      )}
    </>
  );
}
