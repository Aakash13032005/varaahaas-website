"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { dbError, optionalDate, optionalEmail, optionalId, optionalText, parse, text, type FormState } from "@/lib/crm/forms";

const schema = z.object({
  name: text, phone: optionalText, email: optionalEmail, address: optionalText, designation: optionalText,
  joining_date: optionalDate, branch_id: optionalId, profile_id: optionalId,
  salary: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().min(0).nullable()),
});

export async function saveEmployee(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requireSuper();
  const input = parse(schema, form);
  if ("error" in input) return input;
  const { address, salary, ...staff } = input.data;
  const row = { ...staff, takes_appointments: form.has("takes_appointments") };
  const supabase = await db();
  const saved = id
    ? await supabase.from("employees").update(row).eq("id", id).select("id").single()
    : await supabase.from("employees").insert(row).select("id").single();
  if (saved.error) return saved.error.code === "23505" ? { error: "That login is already linked to another employee." } : dbError(saved.error);
  const { error } = await supabase.from("employee_private").upsert({ employee_id: saved.data.id, address, salary });
  if (error) return dbError(error);

  revalidatePath("/admin/staff");
  if (!id) redirect(`/admin/staff/${saved.data.id}`);
  revalidatePath(`/admin/staff/${id}`);
  return { ok: "Employee saved." };
}

export async function setEmployeeActive(id: string, active: boolean, _: FormState): Promise<FormState> {
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.from("employees").update({ is_active: active }).eq("id", id).select("id").single();
  if (error) return dbError(error);
  revalidatePath(`/admin/staff/${id}`);
  return { ok: active ? "Employee activated." : "Employee deactivated." };
}
