import { z } from "zod";

export type FormState = { error?: string; ok?: string };

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const text = z.string().trim().min(1, "is required").max(200);
export const optionalText = z.preprocess(blank, z.string().trim().max(2000).nullable()).default(null);
export const optionalId = z.preprocess(blank, z.uuid().nullable()).default(null);
export const optionalDate = z.preprocess(blank, z.iso.date().nullable()).default(null);
export const optionalEmail = z.preprocess(blank, z.email("is not a valid email").nullable()).default(null);
export const phone = z.string().trim().max(20).regex(/^[+\d][\d\s-]{6,}$/, "is not a valid phone number");
export const amount = z.coerce.number().min(0, "cannot be negative").max(10_000_000);

/** Validates form input and turns the first problem into a sentence. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): { data: z.infer<S> } | { error: string } {
  const result = schema.safeParse(data instanceof FormData ? Object.fromEntries(data) : data);
  if (result.success) return { data: result.data };
  const issue = result.error.issues[0];
  const field = String(issue.path.at(-1) ?? "Value").replace(/_/g, " ");
  return { error: `${field[0].toUpperCase()}${field.slice(1)} ${issue.message}` };
}

/** Turns database errors into messages an employee can act on. */
export function dbError(error: { code?: string; message: string }): FormState {
  const m = error.message;
  if (error.code === "23505") {
    if (m.includes("customers_phone_key")) return { error: "A customer with this phone number already exists." };
    if (m.includes("profiles_username_key")) return { error: "That username is already taken." };
    return { error: "A record with the same name already exists." };
  }
  if (error.code === "23P01") return { error: "This employee is already booked at that time. Choose another time or employee." };
  if (m.includes("products_stock_check")) return { error: "There is not enough stock for this." };
  if (error.code === "23503") return { error: "This record is used elsewhere, so it cannot be deleted. Deactivate it instead." };
  if (error.code === "42501") return { error: "You do not have permission to do that." };
  if (error.code === "P0001") return { error: m };
  console.error("Database error", error.code, m);
  return { error: "Could not save. Please check the details and try again." };
}
