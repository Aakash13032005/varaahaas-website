"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/crm/action-form";
import { CustomerPicker } from "@/components/crm/customer-picker";
import { Field, Select } from "@/components/crm/ui";
import { APPOINTMENT_STATUS } from "@/lib/crm/constants";
import { money } from "@/lib/crm/format";

import type { ServiceOption } from "@/lib/crm/data";
import type { PickedCustomer } from "../search";
import { saveAppointment } from "./actions";

type Line = { service_id: string; price: number; category_id: string };
// "New Slot Suggested" is set only through the suggestion form, which also records the new date and time.
const STATUS_CHOICES = Object.fromEntries(Object.entries(APPOINTMENT_STATUS).filter(([k]) => k !== "New Slot Suggested"));

export type AppointmentValues = {
  id?: string; customer?: PickedCustomer | null; date: string; time: string; employee_id: string; branch_id: string;
  status: string; discount: number; notes: string; services: { service_id: string; price: number }[];
};

export function AppointmentForm({ values, services, employees, branches }: {
  values: AppointmentValues; services: ServiceOption[];
  employees: { id: string; name: string }[]; branches: { id: string; name: string }[];
}) {
  const byId = new Map(services.map((s) => [s.id, s]));
  const blank: Line = { service_id: "", price: 0, category_id: "" };
  const [lines, setLines] = useState<Line[]>(
    values.services.length
      ? values.services.map((l) => ({ ...l, category_id: byId.get(l.service_id)?.category_id ?? "" }))
      : [blank],
  );
  const [discount, setDiscount] = useState(values.discount);
  const categories = [...new Map(services.map((s) => [s.category_id, s.category])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const update = (i: number, patch: Partial<Line>) => setLines(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((sum, l) => sum + Number(l.price || 0), 0);
  const minutes = lines.reduce((sum, l) => sum + (byId.get(l.service_id)?.duration_minutes ?? 0), 0);

  return (
    <ActionForm action={saveAppointment} submit="Save appointment" className="card grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={values.id ?? ""} />
      <input type="hidden" name="services" value={JSON.stringify(lines.filter((l) => l.service_id).map(({ service_id, price }) => ({ service_id, price })))} />
      <div className="col-span-full"><span className="label">Customer *</span><CustomerPicker initial={values.customer} /></div>
      <Field label="Appointment Date *"><input name="date" type="date" className="input" defaultValue={values.date} required /></Field>
      <Field label="Appointment Time *"><input name="time" type="time" className="input" defaultValue={values.time} required /></Field>

      <fieldset className="col-span-full space-y-2">
        <legend className="label">Services *</legend>
        {!services.length && <p className="text-sm text-amber-700">No services yet. The Super Admin must add them under Services.</p>}
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[1fr_1.4fr_8rem_auto]">
            <select className="input col-span-full sm:col-span-1" value={line.category_id} aria-label="Service category" onChange={(e) => update(i, { category_id: e.target.value, service_id: "", price: 0 })}>
              <option value="">All categories</option>
              {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <select className="input col-span-full sm:col-span-1" value={line.service_id} aria-label="Service name" onChange={(e) => {
              const s = byId.get(e.target.value);
              update(i, { service_id: e.target.value, price: s?.price ?? 0, category_id: s?.category_id ?? line.category_id });
            }}>
              <option value="">Select service</option>
              {services.filter((s) => !line.category_id || s.category_id === line.category_id).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min</option>)}
            </select>
            <input type="number" min="0" step="0.01" className="input" aria-label="Service price" value={line.price} onChange={(e) => update(i, { price: Number(e.target.value) })} />
            <button type="button" className="btn btn-danger" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))} aria-label="Remove service"><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setLines([...lines, blank])}><Plus size={15} /> Add another service</button>
      </fieldset>

      <Field label="Assigned Employee"><Select name="employee_id" defaultValue={values.employee_id} blank="Unassigned" options={employees} /></Field>
      <Field label="Appointment Status"><Select name="status" defaultValue={values.status} options={STATUS_CHOICES} /></Field>
      <Field label="Discount (₹)"><input name="discount" type="number" min="0" step="0.01" className="input" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>
      {branches.length > 1 && !values.id && <Field label="Branch"><Select name="branch_id" defaultValue={values.branch_id} blank="My branch" options={branches} /></Field>}
      <Field label="Special Instructions" wide><textarea name="notes" rows={2} className="input" defaultValue={values.notes} /></Field>
      <p className="col-span-full rounded-lg bg-gold-light px-3 py-2 text-sm">
        Duration <b>{minutes} min</b> · Price <b>{money(total)}</b> · After discount <b>{money(Math.max(0, total - discount))}</b>
      </p>
    </ActionForm>
  );
}
