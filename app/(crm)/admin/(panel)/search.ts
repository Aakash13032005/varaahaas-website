"use server";
import { requireUser } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { safeSearch } from "@/lib/crm/format";

export type PickedCustomer = { id: string; name: string; phone: string };

export async function searchCustomers(input: string): Promise<PickedCustomer[]> {
  await requireUser();
  const q = safeSearch(input);
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const supabase = await db();
  const { data } = await supabase.from("customers").select("id, name, phone").eq("is_active", true)
    .or([`name.ilike.%${q}%`, ...(digits.length >= 3 ? [`phone_normalized.ilike.%${digits}%`] : [])].join(","))
    .order("name").limit(10);
  return data ?? [];
}
