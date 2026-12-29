"use client";
import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/crm/auth-card";
import { browserDb } from "@/lib/crm/supabase/browser";

export default function ForgotPassword() {
  const [state, setState] = useState<{ sent?: boolean; error?: string; busy?: boolean }>({});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    setState({ busy: true });
    const { error } = await browserDb().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin/reset-password` });
    setState(error ? { error: error.message } : { sent: true });
  }

  return (
    <AuthCard title="Reset your password">
      {state.sent ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">If that account exists, a recovery link has been sent. Open it on this device and choose a new password.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block"><span className="label">Admin email</span><input name="email" type="email" className="input" required /></label>
          {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
          <button className="btn btn-primary w-full" disabled={state.busy}>{state.busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <p className="mt-4 text-center text-sm"><Link href="/admin/login" className="link">Back to sign in</Link></p>
    </AuthCard>
  );
}
