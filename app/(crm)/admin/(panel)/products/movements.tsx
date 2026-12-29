import { Empty } from "@/components/crm/ui";
import { db } from "@/lib/crm/supabase/server";
import { INVENTORY_TYPES } from "@/lib/crm/constants";
import { date, money, time } from "@/lib/crm/format";

export async function recentMovements(type?: string, limit = 30) {
  const supabase = await db();
  let query = supabase.from("inventory_transactions").select("*, products(name, unit), vendors(name)");
  if (type) query = query.eq("type", type);
  const { data } = await query.order("created_at", { ascending: false }).limit(limit);
  return data ?? [];
}

export function Movements({ rows }: { rows: Awaited<ReturnType<typeof recentMovements>> }) {
  if (!rows.length) return <Empty>No stock entries yet.</Empty>;
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>When</th><th>Product</th><th>Entry</th><th>Quantity</th><th>Unit price</th><th>Vendor</th><th>Note</th></tr></thead>
      <tbody>{rows.map((m) => (
        <tr key={m.id}>
          <td>{date(m.created_at)} {time(m.created_at)}</td><td>{m.products.name}</td>
          <td>{INVENTORY_TYPES[m.type as keyof typeof INVENTORY_TYPES]}</td>
          <td>{Number(m.quantity)} {m.products.unit}</td>
          <td>{m.unit_cost == null ? "—" : money(m.unit_cost)}</td><td>{m.vendors?.name ?? "—"}</td><td>{m.note ?? "—"}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
