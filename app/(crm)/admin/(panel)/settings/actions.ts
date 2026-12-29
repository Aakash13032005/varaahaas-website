"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { dbError, optionalEmail, optionalText, parse, text, type FormState } from "@/lib/crm/forms";

const schema = z.object({
  salon_name: text, address: optionalText, phone: optionalText, email: optionalEmail, tax_id: optionalText,
  default_tax_rate: z.coerce.number().min(0).max(100),
  invoice_prefix: z.string().regex(/^[A-Za-z0-9]{1,8}$/, "must be 1–8 letters or numbers"),
  invoice_footer: optionalText,
  currency_symbol: z.string().trim().min(1, "is required").max(5),
});

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  await requireSuper();
  const input = parse(schema, form);
  if ("error" in input) return input;
  const file = form.get("logo_file");
  let logo: string | null | undefined = form.has("remove_logo") ? null : undefined;
  if (file instanceof File && file.size) {
    if (!["image/png", "image/jpeg"].includes(file.type)) return { error: "The logo must be a PNG or JPG image." };
    if (file.size > 300_000) return { error: "The logo must be smaller than 300 KB." };
    logo = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  }
  const supabase = await db();
  const { error } = await supabase.from("app_settings").update({ ...input.data, ...(logo !== undefined && { logo }) }).eq("id", true).select("id").single();
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: "Settings saved." };
}
