import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePerm } from "@/lib/crm/auth";
import { loadInvoice } from "@/lib/crm/invoice";
import { date, money } from "@/lib/crm/format";
import { BRAND } from "@/lib/crm/brand";
import { PAYMENT_METHODS, PAYMENT_STATUS } from "@/lib/crm/constants";
import { ActionForm } from "@/components/crm/action-form";
import { Badge, PageHeader, Select } from "@/components/crm/ui";
import { PrintButton } from "@/components/crm/print-button";
import { addPayment, voidBill } from "../actions";

export const metadata = { title: "Invoice" };

export default async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePerm("billing", "reports");
  const { id } = await params;
  const data = await loadInvoice(id);
  if (!data) notFound();
  const { bill: b, settings: s, methods } = data;
  const cash = (n: number | string) => money(n, s.currency_symbol);

  return (
    <>
      <div className="no-print">
        <PageHeader title={`Invoice ${b.invoice_number}`}>
          <Link href="/admin/billing" className="btn">All bills</Link>
          {can(me, "billing.edit") && !b.is_void && <Link href={`/admin/billing/${id}/edit`} className="btn">Edit bill</Link>}
          <PrintButton />
          <a href={`/admin/billing/${id}/pdf`} className="btn btn-primary">Download PDF</a>
        </PageHeader>
      </div>

      <article className="card mx-auto max-w-3xl sm:p-8!">
        {b.is_void && <p className="mb-4 rounded-lg border-2 border-red-500 p-2 text-center font-bold text-red-600">CANCELLED — {b.void_reason}</p>}
        <header className="flex flex-wrap justify-between gap-4 border-accent border-b-2 pb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.logo || BRAND.logo} alt={`${s.salon_name} logo`} className="h-20 w-18 object-contain" />
            <div>
              <h2 className="text-brand-dark text-xl font-bold uppercase">{s.salon_name}</h2>
              <p className="max-w-xs text-xs whitespace-pre-line text-slate-500">{[s.address, s.phone, s.email, s.tax_id && `Tax ID: ${s.tax_id}`].filter(Boolean).join("\n")}</p>
            </div>
          </div>
          <div className="text-right text-sm">
            <div className="text-lg font-bold text-brand tracking-widest">INVOICE</div>
            <div className="font-semibold">{b.invoice_number}</div>
            <div className="text-slate-500">{date(b.billing_date)}</div>
          </div>
        </header>

        <div className="py-4 text-sm">
          <div className="text-xs text-slate-500">Billed to</div>
          <div className="font-semibold">{b.customers.name}</div>
          <div>{b.customers.phone}</div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-slate-300 text-xs text-slate-500 uppercase">
              <tr><th className="py-2 pr-2">Service</th><th className="px-2 text-right">Qty</th><th className="px-2 text-right">Price</th><th className="px-2 text-right">Discount</th><th className="pl-2 text-right">Amount</th></tr>
            </thead>
            <tbody>
              {b.invoice_items.map((i: { id: string; service_name: string; employees: { name: string } | null; quantity: number; unit_price: number; discount: number; line_total: number }) => (
                <tr key={i.id} className="border-b border-slate-100">
                  <td className="py-2 pr-2">{i.service_name}{i.employees && <span className="block text-xs text-slate-400">by {i.employees.name}</span>}</td>
                  <td className="px-2 text-right">{i.quantity}</td><td className="px-2 text-right">{cash(i.unit_price)}</td>
                  <td className="px-2 text-right">{cash(i.discount)}</td><td className="pl-2 text-right">{cash(i.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 ml-auto max-w-64 space-y-1 text-sm">
          {[["Subtotal", cash(b.subtotal)], ["Discount", cash(b.discount)], [`Tax (${Number(b.tax_rate)}%)`, cash(b.tax_amount)]].map(([k, v]) => (
            <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd>{v}</dd></div>
          ))}
          <div className="flex justify-between border-t-2 border-navy pt-1 text-base font-bold"><dt>Total</dt><dd>{cash(b.total)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Amount paid</dt><dd>{cash(b.amount_paid)}</dd></div>
          <div className="flex justify-between font-semibold"><dt>Balance due</dt><dd data-testid="balance">{cash(b.balance)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Payment method</dt><dd>{methods}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><Badge value={b.status} label={PAYMENT_STATUS[b.status as keyof typeof PAYMENT_STATUS]} /></dd></div>
        </dl>
        {b.notes && <p className="mt-4 text-sm text-slate-600">{b.notes}</p>}
        <p className="mt-6 border-t border-slate-200 pt-3 text-center text-sm text-slate-500">{s.invoice_footer}</p>
      </article>

      <div className="no-print mx-auto mt-4 grid max-w-3xl gap-4">
        {b.payments.length > 0 && (
          <section className="card">
            <h2 className="mb-2 font-semibold text-navy">Payments</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {b.payments.map((p: { id: string; paid_on: string; method: keyof typeof PAYMENT_METHODS; reference: string | null; amount: number }) => (
                <li key={p.id} className="flex justify-between py-1.5"><span>{date(p.paid_on)} · {PAYMENT_METHODS[p.method]}{p.reference && ` · ${p.reference}`}</span><b>{cash(p.amount)}</b></li>
              ))}
            </ul>
          </section>
        )}
        {can(me, "billing") && !b.is_void && Number(b.balance) > 0 && (
          <section className="card">
            <h2 className="mb-2 font-semibold text-navy">Record a payment</h2>
            <ActionForm key={b.amount_paid} action={addPayment.bind(null, id)} submit="Record payment" className="grid gap-3 sm:grid-cols-3">
              <input name="amount" type="number" step="0.01" min="0.01" max={b.balance} defaultValue={b.balance} className="input" aria-label="Amount" required />
              <Select name="method" options={PAYMENT_METHODS} aria-label="Payment method" />
              <input name="reference" className="input" placeholder="Reference (optional)" aria-label="Reference" />
            </ActionForm>
          </section>
        )}
        {me.isSuper && !b.is_void && (
          <details className="card">
            <summary className="cursor-pointer text-sm font-medium text-red-700">Cancel this bill</summary>
            <p className="my-2 text-xs text-slate-500">Bills are never deleted. A cancelled bill stays on record but is left out of sales and reports. Refund any money received yourself.</p>
            <ActionForm action={voidBill.bind(null, id)} submit="Cancel bill" buttonClass="btn btn-danger" className="space-y-2" confirm="Cancel this bill? This cannot be undone.">
              <input name="reason" className="input" placeholder="Reason" required />
            </ActionForm>
          </details>
        )}
      </div>
    </>
  );
}
