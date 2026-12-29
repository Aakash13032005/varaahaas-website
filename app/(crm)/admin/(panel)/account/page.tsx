import { requireUser } from "@/lib/crm/auth";
import { ActionForm } from "@/components/crm/action-form";
import { Field, PageHeader } from "@/components/crm/ui";
import { changePassword } from "./actions";

export const metadata = { title: "My account" };

export default async function Account() {
  const me = await requireUser();
  return (
    <>
      <PageHeader title="My Account" subtitle={me.email} />
      <ActionForm action={changePassword} submit="Change password" className="card grid max-w-md gap-4">
        <Field label="New password"><input name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></Field>
        <Field label="Repeat new password"><input name="confirm" type="password" minLength={8} className="input" autoComplete="new-password" required /></Field>
      </ActionForm>
    </>
  );
}
