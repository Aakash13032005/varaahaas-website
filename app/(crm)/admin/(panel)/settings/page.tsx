import { requireSuper } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { BRAND } from "@/lib/crm/brand";
import { ActionForm } from "@/components/crm/action-form";
import { Field, PageHeader } from "@/components/crm/ui";
import { saveSettings } from "./actions";

export const metadata = { title: "Settings" };

export default async function Settings() {
  await requireSuper();
  const supabase = await db();
  const { data: s } = await supabase.from("app_settings").select("*").single();
  return (
    <>
      <PageHeader title="Settings" subtitle="These details are printed on every invoice." />
      <ActionForm action={saveSettings} submit="Save settings" className="card grid gap-4 sm:grid-cols-2">
        <Field label="Salon name"><input name="salon_name" className="input" defaultValue={s?.salon_name} required /></Field>
        <Field label="Phone"><input name="phone" className="input" defaultValue={s?.phone ?? ""} /></Field>
        <Field label="Email"><input name="email" type="email" className="input" defaultValue={s?.email ?? ""} /></Field>
        <Field label="Tax ID (GSTIN)"><input name="tax_id" className="input" defaultValue={s?.tax_id ?? ""} /></Field>
        <Field label="Default tax (%)"><input name="default_tax_rate" type="number" min="0" max="100" step="0.01" className="input" defaultValue={s?.default_tax_rate} /></Field>
        <Field label="Invoice number prefix"><input name="invoice_prefix" className="input" defaultValue={s?.invoice_prefix} required /></Field>
        <Field label="Currency symbol (invoices and receipts)"><input name="currency_symbol" className="input" maxLength={5} defaultValue={s?.currency_symbol} required /></Field>
        <Field label="Logo (PNG or JPG, under 300 KB)"><input name="logo_file" type="file" accept="image/png,image/jpeg" className="input" /></Field>
        <div className="col-span-full flex items-center gap-3 text-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s?.logo || BRAND.logo} alt="Current logo" className="h-16 w-14 object-contain" />
          {s?.logo && <label className="flex items-center gap-2"><input type="checkbox" name="remove_logo" /> Go back to the Varaahaas logo</label>}
        </div>
        <Field label="Address" wide><textarea name="address" rows={2} className="input" defaultValue={s?.address ?? ""} /></Field>
        <Field label="Invoice footer" wide><input name="invoice_footer" className="input" defaultValue={s?.invoice_footer ?? ""} /></Field>
      </ActionForm>
    </>
  );
}
