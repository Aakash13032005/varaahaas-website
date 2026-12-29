"use client";
import { useEffect, useState } from "react";
import { searchCustomers, type PickedCustomer } from "@/app/(crm)/admin/(panel)/search";

/** Find a customer by name or phone number; submits the chosen id as customer_id. */
export function CustomerPicker({ initial }: { initial?: PickedCustomer | null }) {
  const [picked, setPicked] = useState<PickedCustomer | null>(initial ?? null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickedCustomer[] | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return setResults(null);
    let stale = false;
    const timer = setTimeout(async () => {
      const found = await searchCustomers(q);
      if (!stale) setResults(found);
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [q]);

  if (picked) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-brand/30 bg-brand-light px-3 py-2 text-sm">
        <input type="hidden" name="customer_id" value={picked.id} />
        <span><b>{picked.name}</b> · {picked.phone}</span>
        <button type="button" className="link" onClick={() => { setPicked(null); setQ(""); }}>Change</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input className="input" placeholder="Type customer name or phone number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customer" autoComplete="off" />
      {results && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100" onClick={() => setPicked(c)}>
                <b>{c.name}</b> <span className="text-slate-500">{c.phone}</span>
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-2 text-sm text-slate-500">No customer found. <a className="link" href="/admin/customers/new">Add a new customer</a></li>}
        </ul>
      )}
    </div>
  );
}
