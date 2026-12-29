"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerm, requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { PAYMENT_METHODS } from "@/lib/crm/constants";
import { amount, dbError, optionalDate, optionalId, optionalText, parse, type FormState } from "@/lib/crm/forms";

const method = z.enum(Object.keys(PAYMENT_METHODS) as [keyof typeof PAYMENT_METHODS]);
const bill = z.object({
  items: z.array(z.object({
    service_id: z.uuid("must be selected"), employee_id: z.string(),
    quantity: z.number().int().min(1, "must be at least 1").max(100), unit_price: amount, discount: amount,
  })).min(1, "must include at least one service"),
  discount: amount,
  tax_rate: z.coerce.number().min(0).max(100, "cannot be more than 100"),
  notes: optionalText,
});
const create = bill.extend({
  customer_id: z.uuid("must be selected"), appointment_id: optionalId, branch_id: optionalId,
  billing_date: optionalDate, amount_paid: amount, method, reference: optionalText,
});

const read = (form: FormData) => {
  const raw = Object.fromEntries(form);
  return { ...raw, items: JSON.parse(String(raw.items || "[]")) };
};

export async function createBill(_: FormState, form: FormData): Promise<FormState> {
  await requirePerm("billing");
  const input = parse(create, read(form));
  if ("error" in input) return input;
  const supabase = await db();
  const { data, error } = await supabase.rpc("create_invoice", { p: input.data });
  if (error) return dbError(error);
  revalidatePath("/admin/billing");
  redirect(`/admin/billing/${data}`);
}

export async function editBill(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("billing.edit");
  const input = parse(bill, read(form));
  if ("error" in input) return input;
  const supabase = await db();
  const { error } = await supabase.rpc("update_invoice", { p_invoice: id, p: input.data });
  if (error) return dbError(error);
  revalidatePath(`/admin/billing/${id}`);
  redirect(`/admin/billing/${id}`);
}

export async function addPayment(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("billing");
  const input = parse(z.object({ amount: z.coerce.number().positive("must be more than zero"), method, reference: optionalText }), form);
  if ("error" in input) return input;
  const supabase = await db();
  const { error } = await supabase.rpc("record_payment", {
    p_invoice: id, p_amount: input.data.amount, p_method: input.data.method, p_reference: input.data.reference,
  });
  if (error) return dbError(error);
  revalidatePath(`/admin/billing/${id}`);
  return { ok: "Payment recorded." };
}

export async function voidBill(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.rpc("void_invoice", { p_invoice: id, p_reason: String(form.get("reason") ?? "") });
  if (error) return dbError(error);
  revalidatePath(`/admin/billing/${id}`);
  return { ok: "Bill cancelled." };
}
