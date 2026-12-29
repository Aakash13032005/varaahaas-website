"use server";
// Saving and deleting for the simpler modules. Each entry states who may write and what is accepted.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerm, requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { ENQUIRY_STATUS, INVENTORY_TYPES, PAYMENT_METHODS } from "@/lib/crm/constants";
import { amount, dbError, optionalDate, optionalEmail, optionalId, optionalText, parse, phone, text, type FormState } from "@/lib/crm/forms";

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string];
const active = z.preprocess((v) => v === "true" || v === "on", z.boolean());

const RESOURCES = {
  category: { table: "service_categories", path: "/admin/services", perm: null, schema: z.object({ name: text }) },
  service: {
    table: "services", path: "/admin/services", perm: null,
    schema: z.object({
      name: text, category_id: z.uuid("must be selected"), description: optionalText, price: amount,
      duration_minutes: z.coerce.number().int().min(5).max(720), is_active: active,
    }),
  },
  enquiry: {
    table: "enquiries", path: "/admin/enquiries", perm: "enquiries",
    schema: z.object({
      name: text, phone, email: optionalEmail, address: optionalText, enquiry_date: z.iso.date("is required"),
      enquiry_for: optionalText, enquiry_type: optionalText, source: optionalText, assigned_employee_id: optionalId,
      follow_up_date: optionalDate, notes: optionalText, status: z.enum(keys(ENQUIRY_STATUS)),
    }),
  },
  feedback: {
    table: "feedbacks", path: "/admin/feedback", perm: "feedback",
    schema: z.object({ customer_id: z.uuid("must be selected"), rating: z.coerce.number().int().min(1).max(5), comments: optionalText }),
  },
  product: {
    table: "products", path: "/admin/products/list", perm: "inventory",
    schema: z.object({
      name: text, category: optionalText, vendor_id: optionalId, unit: text, cost_price: amount, sale_price: amount,
      reorder_level: amount, is_active: active,
    }),
  },
  stock: {
    table: "inventory_transactions", path: "/admin/inventory", perm: "inventory",
    schema: z.object({
      product_id: z.uuid("must be selected"), type: z.enum(keys(INVENTORY_TYPES)),
      quantity: z.coerce.number().refine((n) => n !== 0, "cannot be zero"), note: optionalText,
      vendor_id: optionalId, unit_cost: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number().min(0).nullable()),
    }).refine((v) => v.type === "adjustment" || v.quantity > 0, { path: ["quantity"], message: "must be more than zero" }),
  },
  vendor: {
    table: "vendors", path: "/admin/products/vendors", perm: "inventory",
    schema: z.object({ name: text, phone: optionalText, email: optionalEmail, address: optionalText, notes: optionalText, is_active: active }),
  },
  expense: {
    table: "expenses", path: "/admin/expenses", perm: "expenses",
    schema: z.object({
      expense_date: z.iso.date("is required"), category: text, description: optionalText,
      amount: z.coerce.number().positive("must be more than zero"), method: z.enum(keys(PAYMENT_METHODS)),
    }),
  },
  branch: { table: "branches", path: "/admin/branches", perm: null, schema: z.object({ name: text, address: optionalText, phone: optionalText, is_active: active }) },
} as const;

export type Resource = keyof typeof RESOURCES;

async function guard(resource: Resource) {
  const r = RESOURCES[resource];
  if (!r) throw new Error("Unknown record type");
  if (r.perm) await requirePerm(r.perm);
  else await requireSuper();
  return r;
}

export async function saveRecord(resource: Resource, id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const r = await guard(resource);
  const input = parse(r.schema, form);
  if ("error" in input) return input;
  const supabase = await db();
  // The row was validated against this resource's own schema just above.
  const row = input.data as Record<string, unknown>;
  // Saving an imported service confirms its price and duration.
  if (resource === "service") row.needs_review = false;
  const { error } = id
    ? await supabase.from(r.table).update(row).eq("id", id).select("id").single()
    : await supabase.from(r.table).insert(row);
  if (error) return dbError(error);
  revalidatePath(r.path);
  if (id || resource === "enquiry") redirect(r.path);
  return { ok: "Saved." };
}

export async function deleteRecord(resource: "category" | "feedback" | "expense" | "enquiry", id: string, _: FormState): Promise<FormState> {
  const r = await guard(resource);
  await requireSuper();
  const supabase = await db();
  const { error } = await supabase.from(r.table).delete().eq("id", id).select("id").single();
  if (error) return dbError(error);
  revalidatePath(r.path);
  redirect(r.path);
}

export async function convertEnquiry(id: string, _: FormState): Promise<FormState> {
  await requirePerm("enquiries");
  await requirePerm("customers");
  const supabase = await db();
  const { data, error } = await supabase.rpc("convert_enquiry", { p_enquiry: id });
  if (error) return dbError(error);
  redirect(`/admin/customers/${data}`);
}
