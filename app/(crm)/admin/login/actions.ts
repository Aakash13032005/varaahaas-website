"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/crm/supabase/server";
import { adminDb } from "@/lib/crm/supabase/admin";
import type { FormState } from "@/lib/crm/forms";

export async function login(_: FormState, form: FormData): Promise<FormState> {
  let email = String(form.get("identifier") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const failed = { error: "Incorrect email/username or password, or the account is not approved." };
  if (!email || !password) return { error: "Enter your email or username and password." };

  if (!email.includes("@")) {
    // Username sign-in: the matching email is looked up on the server and never sent to the browser.
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: "Please sign in with your email address." };
    const { data } = await adminDb().from("admin_members").select("email")
      .ilike("username", email.replace(/[%_\\]/g, "\\$&")).maybeSingle();
    if (!data) return failed;
    email = data.email;
  }
  const supabase = await db();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return failed;
  const { data: member } = await supabase.from("admin_members").select("active").eq("user_id", data.user.id).maybeSingle();
  if (!member?.active) {
    await supabase.auth.signOut();
    return failed;
  }
  redirect("/admin");
}

export async function logout() {
  const supabase = await db();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
