import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { can, getMe } from "@/lib/crm/auth";
import { loadInvoice } from "@/lib/crm/invoice";
import { date } from "@/lib/crm/format";
import { BRAND } from "@/lib/crm/brand";
import { PAYMENT_STATUS } from "@/lib/crm/constants";

// The built-in PDF fonts cover Latin characters only, so the rupee sign is written "Rs.".
const symbolFor = (symbol: string) => (/^[\x20-\x7e\xa0-\xff]+$/.test(symbol) ? symbol : "Rs.");
const amount = (n: number | string) => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me?.active || !can(me, "billing", "reports")) return new Response("Not allowed", { status: 403 });
  const data = await loadInvoice((await params).id);
  if (!data) return new Response("Not found", { status: 404 });
  const { bill: b, settings: s, methods } = data;
  const rs = (n: number | string) => `${symbolFor(s.currency_symbol)} ${amount(n)}`;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = s.logo || `data:image/png;base64,${(await readFile(join(process.cwd(), "public", BRAND.logo))).toString("base64")}`;
  const size = doc.getImageProperties(logo);
  const scale = Math.min(20 / size.width, 24 / size.height);
  doc.addImage(logo, size.fileType, 14, 13, size.width * scale, size.height * scale);
  doc.setTextColor(91, 61, 184).setFont("helvetica", "bold").setFontSize(16).text(s.salon_name.toUpperCase(), 38, 20);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90);
  const contact = [s.address, s.phone, s.email, s.tax_id && `Tax ID: ${s.tax_id}`].filter(Boolean).join("\n");
  doc.text(doc.splitTextToSize(contact, 90), 38, 26);
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(114, 81, 214).text("INVOICE", 196, 20, { align: "right" });
  doc.setFontSize(10).setTextColor(30).text(b.invoice_number, 196, 26, { align: "right" });
  doc.setFont("helvetica", "normal").text(date(b.billing_date), 196, 31, { align: "right" });
  doc.line(14, 42, 196, 42);
  doc.setFontSize(9).setTextColor(120).text("Billed to", 14, 49);
  doc.setFontSize(11).setTextColor(30).text([b.customers.name, b.customers.phone], 14, 55);
  if (b.is_void) doc.setFontSize(14).setTextColor(200, 0, 0).text("CANCELLED", 196, 55, { align: "right" });

  autoTable(doc, {
    startY: 66,
    head: [["Service", "Qty", "Price", "Discount", "Amount"]],
    body: b.invoice_items.map((i: { service_name: string; quantity: number; unit_price: number; discount: number; line_total: number }) =>
      [i.service_name, i.quantity, rs(i.unit_price), rs(i.discount), rs(i.line_total)]),
    headStyles: { fillColor: [114, 81, 214] },
    didParseCell: (c) => { if (c.column.index > 0) c.cell.styles.halign = "right"; },
  });
  autoTable(doc, {
    theme: "plain",
    margin: { left: 110 },
    body: [
      ["Subtotal", rs(b.subtotal)], ["Discount", rs(b.discount)], [`Tax (${Number(b.tax_rate)}%)`, rs(b.tax_amount)],
      ["Total", rs(b.total)], ["Amount paid", rs(b.amount_paid)], ["Balance due", rs(b.balance)],
      ["Payment method", methods], ["Status", PAYMENT_STATUS[b.status as keyof typeof PAYMENT_STATUS]],
    ],
    columnStyles: { 1: { halign: "right" } },
    didParseCell: (c) => { if (c.row.index === 3 || c.row.index === 5) c.cell.styles.fontStyle = "bold"; },
  });
  const end = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  doc.setFontSize(10).setTextColor(100).text(doc.splitTextToSize(s.invoice_footer ?? "", 180), 105, Math.min(end + 14, 285), { align: "center" });

  return new Response(doc.output("arraybuffer"), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${b.invoice_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
