import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./supabase/server";
import type { Permission } from "./constants";

export type Me = {
  id: string; email: string; full_name: string; role: "owner" | "staff";
  permissions: Permission[]; branch_id: string | null; active: boolean; isSuper: boolean;
};

/** The signed-in admin, from the existing admin_members table. */
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await db();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("admin_members").select("*").eq("user_id", user.id).maybeSingle();
  if (!data) return null;
  return { ...data, id: data.user_id, email: user.email ?? data.email, isSuper: data.role === "owner" };
});

export function can(me: Me, ...permissions: Permission[]) {
  return me.isSuper || permissions.some((p) => me.permissions.includes(p));
}

export async function requireUser() {
  const me = await getMe();
  if (!me?.active) redirect("/admin/login");
  return me;
}

/** Page and action guard. The database enforces the same rules again through RLS. */
export async function requirePerm(...permissions: Permission[]) {
  const me = await requireUser();
  if (!can(me, ...permissions)) redirect("/admin?denied=1");
  return me;
}

export async function requireSuper() {
  const me = await requireUser();
  if (!me.isSuper) redirect("/admin?denied=1");
  return me;
}
