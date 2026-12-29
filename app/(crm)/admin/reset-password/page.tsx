"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/crm/auth-card";
import { browserDb } from "@/lib/crm/supabase/browser";

export default function ResetPassword() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [state, setState] = useState<{ done?: boolean; error?: string; busy?: boolean }>({});

  useEffect(() => {
    const supabase = browserDb();
    // The browser client exchanges the code in the email link for a session by itself.
    supabase.auth.getSession().then(({ data }) => setReady((was) => was || !!data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password.length < 8) return setState({ error: "Use at least 8 characters." });
    if (password !== form.get("confirm")) return setState({ error: "The two passwords do not match." });
    setState({ busy: true });
    const supabase = browserDb();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setState({ error: error.message });
    await supabase.auth.signOut();
    setState({ done: true });
  }

  return (
    <AuthCard title="Choose a new password">
      {state.done ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-700">Password updated.</p>
      ) : ready === false ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">This reset link is invalid or has expired. Request a new one.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block"><span className="label">New password</span><input name="password" type="password" className="input" autoComplete="new-password" required /></label>
          <label className="block"><span className="label">Repeat new password</span><input name="confirm" type="password" className="input" autoComplete="new-password" required /></label>
          {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
          <button className="btn btn-primary w-full" disabled={!ready || state.busy}>{state.busy ? "Saving…" : "Update password"}</button>
        </form>
      )}
      <p className="mt-4 text-center text-sm"><Link href="/admin/login" className="link">Back to sign in</Link></p>
    </AuthCard>
  );
}
