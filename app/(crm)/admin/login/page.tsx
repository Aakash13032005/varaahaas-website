import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/crm/auth";
import { ActionForm } from "@/components/crm/action-form";
import { AuthCard } from "@/components/crm/auth-card";
import { login } from "./actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if ((await getMe())?.active) redirect("/admin");
  return (
    <AuthCard title="Admin sign in">
      <ActionForm action={login} submit="Sign in" className="space-y-4" buttonClass="btn btn-primary w-full">
        <label className="block">
          <span className="label">Email or username</span>
          <input name="identifier" className="input" autoComplete="username" required />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input name="password" type="password" className="input" autoComplete="current-password" required />
        </label>
      </ActionForm>
      <div className="mt-4 flex justify-between text-sm">
        <Link href="/admin/forgot-password" className="link">Forgot password?</Link>
        <a href="/" className="link">Website</a>
      </div>
    </AuthCard>
  );
}
