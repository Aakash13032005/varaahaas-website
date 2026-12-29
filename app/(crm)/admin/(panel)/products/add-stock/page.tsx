import { requirePerm } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { PageHeader } from "@/components/crm/ui";
import { Movements, recentMovements } from "../movements";
import { StockForm } from "../stock-form";

export const metadata = { title: "Add Stock" };

export default async function AddStock() {
  await requirePerm("inventory");
  const supabase = await db();
  const [{ data: products }, { data: vendors }, rows] = await Promise.all([
    supabase.from("products").select("id, name, stock, unit").eq("is_active", true).order("name"),
    supabase.from("vendors").select("id, name").eq("is_active", true).order("name"),
    recentMovements("purchase"),
  ]);
  return (
    <>
      <PageHeader title="Add Stock" subtitle="Record products received from a vendor." />
      <section className="card mb-4"><StockForm type="purchase" submit="Add stock" products={products ?? []} vendors={vendors ?? []} resetKey={rows[0]?.id} /></section>
      <section className="card"><h2 className="mb-3 font-semibold">Recent purchases</h2><Movements rows={rows} /></section>
    </>
  );
}
