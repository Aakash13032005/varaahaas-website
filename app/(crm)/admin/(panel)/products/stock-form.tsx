import { ActionForm } from "@/components/crm/action-form";
import { Field, Select } from "@/components/crm/ui";
import { saveRecord } from "../records";

/** One stock movement of a fixed kind: a purchase adds, use and sale remove, a correction does either. */
export function StockForm({ type, submit, products, vendors, resetKey }: {
  type: "purchase" | "usage" | "sale" | "adjustment"; submit: string; resetKey?: string;
  products: { id: string; name: string; stock: number; unit: string }[]; vendors?: { id: string; name: string }[];
}) {
  return (
    <ActionForm key={resetKey} action={saveRecord.bind(null, "stock", null)} submit={submit} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="type" value={type} />
      <Field label="Product *">
        <Select name="product_id" blank="Select product" required options={products.map((p) => ({ id: p.id, name: `${p.name} (${Number(p.stock)} ${p.unit} in stock)` }))} />
      </Field>
      <Field label={type === "adjustment" ? "Change (use − to reduce) *" : "Quantity *"}>
        <input name="quantity" type="number" step="0.01" min={type === "adjustment" ? undefined : "0.01"} className="input" required />
      </Field>
      {vendors && <Field label="Vendor"><Select name="vendor_id" blank="No vendor" options={vendors} /></Field>}
      {vendors && <Field label="Purchase price per unit (₹)"><input name="unit_cost" type="number" min="0" step="0.01" className="input" /></Field>}
      <Field label="Note" wide><input name="note" className="input" /></Field>
    </ActionForm>
  );
}
