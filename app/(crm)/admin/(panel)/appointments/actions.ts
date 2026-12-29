"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/crm/constants";
import { normalizePhone } from "@/lib/crm/format";
import { amount, dbError, optionalId, optionalText, parse, type FormState } from "@/lib/crm/forms";

const status = z.enum(Object.keys(APPOINTMENT_STATUS) as [AppointmentStatus]);
const schema = z.object({
  id: optionalId,
  customer_id: z.uuid("must be selected"),
  date: z.iso.date("is required"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "is required"),
  employee_id: optionalId,
  branch_id: optionalId,
  status,
  discount: amount,
  notes: optionalText,
  services: z.array(z.object({ service_id: z.uuid("must be selected"), price: amount })).min(1, "must include at least one service"),
});

function refresh(id?: string) {
  revalidatePath("/admin/appointments");
  if (id) revalidatePath(`/admin/appointments/${id}`);
}

export async function saveAppointment(_: FormState, form: FormData): Promise<FormState> {
  await requirePerm("appointments");
  const raw = Object.fromEntries(form);
  const input = parse(schema, { ...raw, services: JSON.parse(String(raw.services || "[]")) });
  if ("error" in input) return input;
  const supabase = await db();
  const { data, error } = await supabase.rpc("save_appointment", { p: input.data });
  if (error) return dbError(error);
  refresh(data);
  redirect(`/admin/appointments/${data}`);
}

export async function setStatus(id: string, next: AppointmentStatus, _: FormState): Promise<FormState> {
  await requirePerm("appointments");
  const supabase = await db();
  const { error } = await supabase.from("bookings")
    .update({ status: status.parse(next), suggested_date: null, suggested_time: null }).eq("id", id).select("id").single();
  if (error) return dbError(error);
  refresh(id);
  return { ok: `Marked as ${APPOINTMENT_STATUS[next]}.` };
}

export async function assignEmployee(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("appointments");
  const input = parse(z.object({ employee_id: optionalId }), form);
  if ("error" in input) return input;
  const supabase = await db();
  const { error } = await supabase.from("bookings").update(input.data).eq("id", id).select("id").single();
  if (error) return dbError(error);
  refresh(id);
  return { ok: "Employee updated." };
}

/** Links a booking to the customer with the same phone number, creating one if there is none. */
export async function linkCustomer(id: string, _: FormState): Promise<FormState> {
  await requirePerm("appointments");
  const supabase = await db();
  const { data: b } = await supabase.from("bookings").select("name, phone, email").eq("id", id).single();
  if (!b) return { error: "Booking not found." };
  const find = () => supabase.from("customers").select("id").eq("phone_normalized", normalizePhone(b.phone)).maybeSingle();
  let { data: customer } = await find();
  if (!customer) {
    const { error } = await supabase.from("customers").insert({ name: b.name, phone: b.phone, email: b.email });
    if (error) return dbError(error);
    ({ data: customer } = await find());
  }
  if (!customer) return { error: "This phone number cannot be saved. Add the customer under Clients." };
  const { error } = await supabase.from("bookings").update({ customer_id: customer.id }).eq("id", id);
  if (error) return dbError(error);
  refresh(id);
  return { ok: "Customer linked." };
}

export async function suggestSlot(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requirePerm("appointments");
  const input = parse(z.object({ date: z.iso.date("is required"), time: z.string().min(5, "is required") }), form);
  if ("error" in input) return input;
  const supabase = await db();
  const { error } = await supabase.rpc("admin_suggest_booking_slot", { p_booking_id: id, p_date: input.data.date, p_time: input.data.time });
  if (error) return dbError(error);
  refresh(id);
  return { ok: "New slot suggested. Send it to the customer on WhatsApp." };
}

export async function deleteBooking(id: string, _: FormState): Promise<FormState> {
  await requirePerm("appointments");
  const supabase = await db();
  const { error } = await supabase.from("bookings").delete().eq("id", id).select("id").single();
  if (error) return dbError(error);
  refresh();
  redirect("/admin/appointments");
}
