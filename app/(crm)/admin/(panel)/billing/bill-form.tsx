"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/crm/action-form";
import { CustomerPicker } from "@/components/crm/customer-picker";
import { Field, Select } from "@/components/crm/ui";
import { PAYMENT_METHODS } from "@/lib/crm/constants";
import { money } from "@/lib/crm/format";
import type { ServiceOption } from "@/lib/crm/data";
import type { FormState } from "@/lib/crm/forms";
import type { PickedCustomer } from "../search";

export type BillLine = { service_id: string; employee_id: string; quantity: number; unit_price: number; discount: number };
export type BillValues = {
  customer?: PickedCustomer | null; appointment_id?: string; items: BillLine[];
  discount: number; tax_rate: number; notes: string; billing_date: string; amount_paid?: number;
};

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function BillForm({ action, values, services, employees, branches = [], editing }: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  values: BillValues; services: ServiceOption[]; employees: { id: string; name: string }[];
  branches?: { id: string; name: string }[]; editing?: boolean;
}) {
  const byId = new Map(services.map((s) => [s.id, s]));
  const blank = { service_id: "", employee_id: "", quantity: 1, unit_price: 0, discount: 0, category_id: "" };
  const [lines, setLines] = useState(
    values.items.length ? values.items.map((l) => ({ ...l, category_id: byId.get(l.service_id)?.category_id ?? "" })) : [blank],
  );
  const [discount, setDiscount] = useState(values.discount);
  const [taxRate, setTaxRate] = useState(values.tax_rate);
  const [paid, setPaid] = useState<string>(values.amount_paid === undefined ? "" : String(values.amount_paid));
  const update = (i: number, patch: Partial<typeof blank>) => setLines(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const categories = [...new Map(services.map((s) => [s.category_id, s.category])).entries()].sort((a, b) => a[1].localeCompare(b[1]));

  // A preview only: the database calculates the figures that are saved.
  const subtotal = round(lines.reduce((s, l) => s + l.quantity * l.unit_price, 0));
  const discounts = round(lines.reduce((s, l) => s + l.discount, 0) + discount);
  const tax = round(((subtotal - discounts) * taxRate) / 100);
  const total = round(subtotal - discounts + tax);
  const paying = Number(paid || 0);
  const pending = round(total - paying);
  const status = paying <= 0 && total > 0 ? "Pending" : pending <= 0 ? "Paid" : "Partially Paid";

  const num = (v: number, set: (n: number) => void, label: string, min = 0, step = "0.01") => (
    <label className="block">
      <span className="mb-0.5 block text-xs text-slate-500">{label}</span>
      <input type="number" min={min} step={step} className="input" value={v} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );

  return (
    <ActionForm action={action} submit={editing ? "Save changes" : "Generate bill"} buttonClass="btn btn-gold w-full sm:w-auto" className="grid gap-4">
      <input type="hidden" name="items" value={JSON.stringify(lines.filter((l) => l.service_id).map(({ service_id, employee_id, quantity, unit_price, discount }) => ({ service_id, employee_id, quantity, unit_price, discount })))} />
      <input type="hidden" name="appointment_id" value={values.appointment_id ?? ""} />

      {!editing && (
        <section className="card grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2"><span className="label">Customer (name or phone) *</span><CustomerPicker initial={values.customer} /></div>
          <Field label="Billing Date"><input type="date" name="billing_date" className="input" defaultValue={values.billing_date} max={values.billing_date} /></Field>
          {branches.length > 1 && <Field label="Branch"><Select name="branch_id" blank="My branch" options={branches} /></Field>}
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Services</h2>
        {!services.length && <p className="text-sm text-amber-700">No services yet. The Super Admin must add them under Services &amp; Prices.</p>}
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 lg:grid-cols-[1fr_1.5fr_1.2fr_4.5rem_7rem_7rem_auto]">
            <label className="block"><span className="mb-0.5 block text-xs text-slate-500">Category</span>
              <select className="input" value={line.category_id} onChange={(e) => update(i, { category_id: e.target.value, service_id: "", unit_price: 0 })}>
                <option value="">All</option>
                {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-0.5 block text-xs text-slate-500">Service *</span>
              <select className="input" value={line.service_id} onChange={(e) => {
                const s = byId.get(e.target.value);
                update(i, { service_id: e.target.value, unit_price: s?.price ?? 0, category_id: s?.category_id ?? line.category_id });
              }}>
                <option value="">Select service</option>
                {services.filter((s) => !line.category_id || s.category_id === line.category_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-0.5 block text-xs text-slate-500">Service provider</span>
              <Select value={line.employee_id} onChange={(e) => update(i, { employee_id: e.target.value })} blank="—" options={employees} />
            </label>
            {num(line.quantity, (n) => update(i, { quantity: n }), "Qty", 1, "1")}
            {num(line.unit_price, (n) => update(i, { unit_price: n }), "Price (₹)")}
            {num(line.discount, (n) => update(i, { discount: n }), "Discount (₹)")}
            <button type="button" className="btn btn-danger self-end" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))} aria-label="Remove service"><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setLines([...lines, blank])}><Plus size={15} /> Add another service</button>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card grid content-start gap-4 sm:grid-cols-2">
          <Field label="Bill discount (₹)"><input name="discount" type="number" min="0" step="0.01" className="input" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>
          <Field label="Tax (%)"><input name="tax_rate" type="number" min="0" max="100" step="0.01" className="input" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} /></Field>
          {!editing && <>
            <Field label="Amount Paid (₹)">
              <span className="flex gap-2">
                <input name="amount_paid" type="number" min="0" step="0.01" className="input" value={paid} placeholder="0" onChange={(e) => setPaid(e.target.value)} />
                <button type="button" className="btn btn-sm" onClick={() => setPaid(String(total))}>Full</button>
              </span>
            </Field>
            <Field label="Payment Method"><Select name="method" options={PAYMENT_METHODS} /></Field>
            <Field label="Payment reference (UPI/card no.)" wide><input name="reference" className="input" /></Field>
          </>}
          <Field label="Notes on the bill" wide><textarea name="notes" rows={2} className="input" defaultValue={values.notes} /></Field>
        </section>
        <section className="card bg-brand-light/60! h-fit">
          <dl className="space-y-2 text-sm">
            {[["Subtotal", money(subtotal)], ["Discount", "− " + money(discounts)], ["Tax", money(tax)]].map(([k, v]) => (
              <div key={k} className="flex justify-between text-slate-600"><dt>{k}</dt><dd>{v}</dd></div>
            ))}
            <div className="flex justify-between border-t border-accent text-brand-dark border-t pt-2 text-xl font-bold"><dt>Total</dt><dd data-testid="bill-total">{money(total)}</dd></div>
            {!editing && <>
              <div className="flex justify-between"><dt>Pending balance</dt><dd>{money(Math.max(0, pending))}</dd></div>
              <div className="flex justify-between"><dt>Payment status</dt><dd>{status}</dd></div>
            </>}
          </dl>
        </section>
      </div>
    </ActionForm>
  );
}
