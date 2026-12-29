"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { dbError, optionalText, parse, type FormState } from "@/lib/crm/forms";

const hhmm = z.string().regex(/^\d{2}:\d{2}/, "is required");

export async function saveDay(day: number, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("appointments");
  const input = parse(z.object({
    is_open: z.enum(["yes", "no"]), open_time: hhmm, close_time: hhmm, slot_minutes: z.coerce.number().int().min(15).max(240),
  }), form);
  if ("error" in input) return input;
  if (input.data.close_time <= input.data.open_time) return { error: "Closing time must be after opening time." };
  const supabase = await db();
  const { error } = await supabase.from("business_hours")
    .update({ ...input.data, is_open: input.data.is_open === "yes" }).eq("day_of_week", day).select("day_of_week").single();
  if (error) return dbError(error);
  revalidatePath("/admin/appointments/availability");
  return { ok: "Saved." };
}

export async function blockDate(_: FormState, form: FormData): Promise<FormState> {
  await requirePerm("appointments");
  const input = parse(z.object({ blocked_date: z.iso.date("is required"), reason: optionalText }), form);
  if ("error" in input) return input;
  const supabase = await db();
  const { error } = await supabase.from("blocked_dates").insert(input.data);
  if (error) return error.code === "23505" ? { error: "That date is already blocked." } : dbError(error);
  revalidatePath("/admin/appointments/availability");
  return { ok: "Date blocked." };
}

export async function unblockDate(id: string, _: FormState): Promise<FormState> {
  await requirePerm("appointments");
  const supabase = await db();
  const { error } = await supabase.from("blocked_dates").delete().eq("id", id).select("id").single();
  if (error) return dbError(error);
  revalidatePath("/admin/appointments/availability");
  return {};
}
