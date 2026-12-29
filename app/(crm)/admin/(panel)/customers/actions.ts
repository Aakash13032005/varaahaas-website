"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerm, requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { normalizePhone } from "@/lib/crm/format";
import { dbError, optionalDate, optionalEmail, optionalId, optionalText, parse, phone, text, type FormState } from "@/lib/crm/forms";

const schema = z.object({
  name: text, phone, whatsapp: optionalText, email: optionalEmail, date_of_birth: optionalDate,
  gender: optionalText, address: optionalText, city: optionalText, notes: optionalText,
  registration_date: z.iso.date("is required"), branch_id: optionalId,
});

export async function saveCustomer(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("customers");
  const input = parse(schema, form);
  if ("error" in input) return input;
  const supabase = await db();
  const { branch_id, ...fields } = input.data;
  const row = branch_id ? { ...fields, branch_id } : fields;

  const { data: existing } = await supabase.from("customers").select("id, name, code")
    .eq("phone_normalized", normalizePhone(row.phone)).maybeSingle();
  if (existing && existing.id !== id) {
    return { error: `This phone number is already registered to ${existing.name} (${existing.code}).` };
  }
  const query = id
    ? supabase.from("customers").update(row).eq("id", id).select("id").single()
    : supabase.from("customers").insert(row).select("id").single();
  const { data, error } = await query;
  if (error) return dbError(error);
  revalidatePath("/admin/customers");
  redirect(`/admin/customers/${data.id}`);
}

export async function setCustomerActive(id: string, active: boolean, _: FormState): Promise<FormState> {
  await requirePerm("customers.delete");
  const supabase = await db();
  const { error } = await supabase.from("customers").update({ is_active: active }).eq("id", id).select("id").single();
  if (error) return dbError(error);
  revalidatePath(`/admin/customers/${id}`);
  return { ok: active ? "Customer restored." : "Customer deactivated." };
}

export async function deleteCustomer(id: string, _: FormState): Promise<FormState> {
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.from("customers").delete().eq("id", id).select("id").single();
  if (error) return dbError(error);
  revalidatePath("/admin/customers");
  redirect("/admin/customers");
}
