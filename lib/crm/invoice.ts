import "server-only";
import { db } from "./supabase/server";
import { PAYMENT_METHODS } from "./constants";

/** Everything printed on an invoice, limited to what the signed-in user may see. */
export async function loadInvoice(id: string) {
  const supabase = await db();
  const [{ data: bill }, { data: settings }] = await Promise.all([
    supabase.from("invoices").select("*, customers(id, name, phone), invoice_items(*, employees(name)), payments(*)").eq("id", id).maybeSingle(),
    supabase.from("app_settings").select("*").single(),
  ]);
  if (!bill || !settings) return null;
  bill.invoice_items.sort((a: { position: number }, b: { position: number }) => a.position - b.position);
  bill.payments.sort((a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at));
  const methods = [...new Set(bill.payments.map((p: { method: keyof typeof PAYMENT_METHODS }) => PAYMENT_METHODS[p.method]))].join(", ");
  return { bill, settings, methods: methods || "—" };
}
