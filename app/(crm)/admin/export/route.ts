import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { can, getMe } from "@/lib/crm/auth";
import { db } from "@/lib/crm/supabase/server";
import { csvCell } from "@/lib/crm/csv";
import { columnsFor, keyOrder, readParams, REPORTS, rpcArgs } from "@/lib/crm/reports";
import { date } from "@/lib/crm/format";
import { salonSettings } from "@/lib/crm/data";

type Row = Record<string, string | number | null>;

export async function GET(request: Request) {
  const me = await getMe();
  if (!me?.active || !can(me, "reports")) return new Response("Not allowed", { status: 403 });

  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const params = readParams(sp);
  const supabase = await db();
  const { data, error } = await supabase.rpc("report_data", rpcArgs(params));
  if (error) return new Response("Could not create the export", { status: 500 });

  const rows = data as Row[];
  const columns = columnsFor(params.report, keyOrder(params.report));
  const def = REPORTS[params.report];
  const name = `${params.report}${def.noDates ? "" : `_${params.from}_to_${params.to}`}`;
  const send = (body: BodyInit, type: string, ext: string) =>
    new Response(body, {
      headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}.${ext}"`, "Cache-Control": "private, no-store" },
    });

  if (sp.format === "xlsx") {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Report", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = columns.map((c) => ({
      header: c.label, key: c.key, width: c.kind === "text" ? 26 : 16,
      style: { numFmt: c.kind === "money" ? "#,##0.00" : c.kind === "date" ? "dd-mmm-yyyy" : c.kind === "text" ? "@" : "0" },
    }));
    for (const row of rows) {
      sheet.addRow(columns.map((c) => {
        const v = row[c.key];
        if (v == null) return null;
        // Real dates and numbers so Excel can sort and total them; phone numbers stay text.
        return c.kind === "date" ? new Date(`${v}T00:00:00Z`) : c.kind === "money" || c.kind === "number" ? Number(v) : String(v);
      }));
    }
    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    return send(await book.xlsx.writeBuffer(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx");
  }

  if (sp.format === "pdf") {
    const doc = new jsPDF({ orientation: columns.length > 5 ? "landscape" : "portrait", format: "a4" });
    doc.setFontSize(14).text(`${(await salonSettings()).salon_name} - ${def.title}`, 14, 15);
    doc.setFontSize(9).text(def.noDates ? "All records" : `${date(params.from)} to ${date(params.to)}`, 14, 21);
    autoTable(doc, {
      startY: 26, styles: { fontSize: 8 }, headStyles: { fillColor: [114, 81, 214] },
      head: [columns.map((c) => c.label)],
      body: rows.map((r) => columns.map((c) => {
        const v = r[c.key];
        if (v == null) return "";
        return c.kind === "date" ? date(String(v)) : c.kind === "money" ? Number(v).toFixed(2) : String(v);
      })),
    });
    return send(doc.output("arraybuffer"), "application/pdf", "pdf");
  }

  // UTF-8 with a byte-order mark so Excel shows non-English names correctly.
  const csv = [columns.map((c) => csvCell(c.label)), ...rows.map((r) => columns.map((c) => csvCell(r[c.key])))]
    .map((line) => line.join(",")).join("\r\n");
  return send("\uFEFF" + csv, "text/csv; charset=utf-8", "csv");
}
