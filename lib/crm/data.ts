import "server-only";
import { cache } from "react";
import { db } from "./supabase/server";
import { BRAND } from "./brand";

export async function activeBranches() {
  const supabase = await db();
  const { data } = await supabase.from("branches").select("id, name").eq("is_active", true).order("created_at");
  return data ?? [];
}

export async function activeEmployees() {
  const supabase = await db();
  const { data } = await supabase.from("employees").select("id, name, branch_id").eq("is_active", true).order("name");
  return data ?? [];
}

export type ServiceOption = { id: string; name: string; price: number; duration_minutes: number; category_id: string; category: string };

export async function activeServices(): Promise<ServiceOption[]> {
  const supabase = await db();
  const { data } = await supabase.from("services")
    .select("id, name, price, duration_minutes, category_id, service_categories(name)")
    .eq("is_active", true).order("name");
  return (data ?? []).map((s) => ({
    ...s, price: Number(s.price),
    category: (s.service_categories as unknown as { name: string }).name,
  }));
}

export const salonSettings = cache(async () => {
  const supabase = await db();
  const { data } = await supabase.from("app_settings").select("*").maybeSingle();
  return {
    ...data,
    salon_name: (data?.salon_name as string) || BRAND.name,
    logo: (data?.logo as string) || BRAND.logo,
    currency_symbol: (data?.currency_symbol as string) || "₹",
  };
});
