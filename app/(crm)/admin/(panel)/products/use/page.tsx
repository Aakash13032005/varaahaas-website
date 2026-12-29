import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { PageHeader } from "@/components/crm/ui";
import { Movements, recentMovements } from "../movements";
import { StockForm } from "../stock-form";

export const metadata = { title: "Use Product in Salon" };

export default async function UseProduct() {
  await requirePerm("inventory");
  const supabase = await db();
  const [{ data: products }, rows] = await Promise.all([
    supabase.from("products").select("id, name, stock, unit").eq("is_active", true).order("name"),
    recentMovements("usage"),
  ]);
  return (
    <>
      <PageHeader title="Use Product in Salon" subtitle="Record products used during services. Stock goes down by this amount." />
      <section className="card mb-4"><StockForm type="usage" submit="Record use" products={products ?? []} resetKey={rows[0]?.id} /></section>
      <section className="card"><h2 className="mb-3 font-semibold">Recent use</h2><Movements rows={rows} /></section>
    </>
  );
}
