"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { adminDb } from "@/lib/crm/supabase/admin";
import { PERMISSIONS, type Permission } from "@/lib/crm/constants";
import { dbError, optionalId, optionalText, parse, type FormState } from "@/lib/crm/forms";

const username = z.preprocess((v) => String(v ?? "").trim().toLowerCase() || null,
  z.string().regex(/^[a-z0-9._-]{3,30}$/, "must be 3–30 letters, numbers, dots or dashes").nullable());
const password = z.preprocess((v) => v || null, z.string().min(8, "must be at least 8 characters").max(72).nullable());
const profile = { full_name: z.string().trim().max(200), username, branch_id: optionalId, role: z.enum(["owner", "staff"]) };
const NO_KEY = "Creating logins or changing another person's password needs SUPABASE_SERVICE_ROLE_KEY in the server settings.";

const chosen = (form: FormData) => form.getAll("permissions").map(String).filter((p): p is Permission => p in PERMISSIONS);

export async function addUser(_: FormState, form: FormData): Promise<FormState> {
  await requireSuper();
  const input = parse(z.object({ ...profile, email: z.email("is not a valid email"), password }), form);
  if ("error" in input) return input;
  const { email, password: secret, role, ...details } = input.data;
  const supabase = await db();

  const existing = await supabase.from("admin_members").select("user_id").ilike("email", email.replace(/[%_\\]/g, "\\$&")).maybeSingle();
  if (existing.data) return { error: "That email already has an admin account." };

  let created: string | null = null;
  if (secret) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: NO_KEY };
    const { data, error } = await adminDb().auth.admin.createUser({ email, password: secret, email_confirm: true });
    // An account that already exists keeps its own password.
    if (error && error.code !== "email_exists") return { error: error.message };
    created = data.user?.id ?? null;
  }

  const added = await supabase.rpc("owner_add_admin", { p_email: email, p_role: role });
  if (added.error) return secret ? dbError(added.error) : { error: "No login exists for this email yet. Enter a password to create one." };
  const { data, error } = await supabase.from("admin_members")
    .update({ ...details, permissions: chosen(form) }).eq("email", email.toLowerCase()).select("user_id").maybeSingle();
  if (error) {
    if (created) await adminDb().auth.admin.deleteUser(created);
    return dbError(error);
  }
  revalidatePath("/admin/users");
  redirect(data ? `/admin/users/${data.user_id}` : "/admin/users");
}

export async function updateUser(id: string, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireSuper();
  const input = parse(z.object({ ...profile, password }), form);
  if ("error" in input) return input;
  const { password: secret, role, ...details } = input.data;
  if (id === me.id && role !== "owner") return { error: "You cannot remove your own Super Admin access." };
  const supabase = await db();
  const { data: current } = await supabase.from("admin_members").select("role").eq("user_id", id).single();
  if (!current) return { error: "User not found." };
  if (current.role !== role) {
    const { error } = await supabase.rpc("owner_change_admin_role", { p_user_id: id, p_role: role });
    if (error) return dbError(error);
  }
  const { error } = await supabase.from("admin_members").update({ ...details, permissions: chosen(form) }).eq("user_id", id).select("user_id").single();
  if (error) return dbError(error);
  if (secret) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: `Details saved. ${NO_KEY}` };
    const changed = await adminDb().auth.admin.updateUserById(id, { password: secret });
    if (changed.error) return { error: changed.error.message };
  }
  revalidatePath(`/admin/users/${id}`);
  return { ok: "User saved." };
}

export async function setUserActive(id: string, active: boolean, _: FormState): Promise<FormState> {
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.rpc("owner_set_admin_active", { p_user_id: id, p_active: active });
  if (error) return dbError(error);
  revalidatePath(`/admin/users/${id}`);
  return { ok: active ? "Account activated." : "Account deactivated. They can no longer see any data." };
}

export async function removeUser(id: string, _: FormState): Promise<FormState> {
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.rpc("owner_remove_admin", { p_user_id: id });
  if (error) return dbError(error);
  revalidatePath("/admin/users");
  redirect("/admin/users");
}
