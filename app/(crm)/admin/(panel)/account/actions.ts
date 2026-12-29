"use server";
import { requireUser } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import type { FormState } from "@/lib/crm/forms";

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== form.get("confirm")) return { error: "The two passwords do not match." };
  const supabase = await db();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: "Password changed." };
}
