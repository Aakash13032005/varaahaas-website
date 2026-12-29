import { db } from "@/lib/crm/supabase/server";
import { activeEmployees, activeServices } from "@/lib/crm/data";
import { CATEGORIES, columnsFor, keyOrder, readParams, REPORTS, reportsIn, rpcArgs, type Category, type Column } from "@/lib/crm/reports";
import { date, money } from "@/lib/crm/format";
import { Empty, PageHeader, Select } from "@/components/crm/ui";
import { PrintButton } from "@/components/crm/print-button";
import { ReportNav } from "./report-nav";

const SHOWN = 500;
type Row = Record<string, string | number | null>;

function cell(column: Column, value: Row[string]) {
  if (value == null) return "—";
  if (column.kind === "money") return money(value);
  if (column.kind === "date") return date(String(value));
  return String(value);
}

function Table({ columns, rows }: { columns: Column[]; rows: Row[] }) {
  const right = (c: Column) => (c.kind === "money" || c.kind === "number" ? "text-right!" : "");
  const totals = columns.map((c) => (c.kind === "money" ? rows.reduce((s, r) => s + Number(r[c.key] ?? 0), 0) : null));
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr>{columns.map((c) => <th key={c.key} className={right(c)}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.slice(0, SHOWN).map((r, i) => (
        <tr key={i}>{columns.map((c) => <td key={c.key} className={right(c)}>{cell(c, r[c.key])}</td>)}</tr>
      ))}</tbody>
      {totals.some((t) => t !== null) && (
        <tfoot><tr className="font-bold">{totals.map((t, i) => <td key={i} className={right(columns[i])}>{t !== null ? money(t) : i === 0 ? "Total" : ""}</td>)}</tr></tfoot>
      )}
    </table></div>
  );
}

/** Employees without the Reports permission still see their own work. */
export async function MyActivity({ from, to }: { from: string; to: string }) {
  const supabase = await db();
  const { data } = await supabase.rpc("my_activity", { p_from: from, p_to: to });
  const columns = columnsFor("my_activity", ["date", "invoice", "customer", "service", "quantity", "amount"]);
  return (
    <>
      <PageHeader title="My Activity" subtitle="Services you have performed" />
      <div className="card">
        <form className="mb-3 flex flex-wrap gap-2">
          <input type="date" name="from" className="input w-auto!" defaultValue={from} aria-label="From" />
          <input type="date" name="to" className="input w-auto!" defaultValue={to} aria-label="To" />
          <button className="btn">Show</button>
        </form>
        {(data as Row[] | null)?.length ? <Table columns={columns} rows={data as Row[]} /> : <Empty>No services recorded for you in this period.</Empty>}
      </div>
    </>
  );
}

export async function ReportView({ category, searchParams }: { category: Category; searchParams: Record<string, string | undefined> }) {
  const choices = reportsIn(category);
  const report = choices.some(([key]) => key === searchParams.report) ? searchParams.report! : choices[0][0];
  const params = readParams({ ...searchParams, report });
  const def = REPORTS[params.report];
  const supabase = await db();
  const [{ data, error }, services, employees] = await Promise.all([
    supabase.rpc("report_data", rpcArgs(params)), activeServices(), activeEmployees(),
  ]);
  if (error) throw new Error(error.message);
  const rows = data as Row[];
  const columns = columnsFor(params.report, keyOrder(params.report));
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  const has = (f: "customer" | "phone" | "service" | "employee") => def.filters?.includes(f);

  return (
    <>
      <PageHeader title={CATEGORIES[category].title} subtitle={`${def.title} · ${def.noDates ? "All records" : `${date(params.from)} – ${date(params.to)}`}`}>
        <a className="btn" href={`/admin/export?${query}&format=csv`}>Export CSV</a>
        <a className="btn" href={`/admin/export?${query}&format=xlsx`}>Export Excel</a>
        <a className="btn" href={`/admin/export?${query}&format=pdf`}>PDF</a>
        <PrintButton />
      </PageHeader>
      <div className="no-print card mb-4 space-y-3">
        <ReportNav category={category} current={params.report} choices={choices.map(([key, r]) => [key, r.title])} />
        {(!def.noDates || def.filters) && (
          <form key={query} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <input type="hidden" name="report" value={params.report} />
            {!def.noDates && <>
              <label className="block"><span className="label">Start Date</span><input type="date" name="from" className="input" defaultValue={params.from} /></label>
              <label className="block"><span className="label">End Date</span><input type="date" name="to" className="input" defaultValue={params.to} /></label>
            </>}
            {has("customer") && <label className="block"><span className="label">Customer Name</span><input name="customer" className="input" defaultValue={params.customer} /></label>}
            {has("phone") && <label className="block"><span className="label">Phone Number</span><input name="phone" className="input" defaultValue={params.phone} /></label>}
            {has("service") && <label className="block"><span className="label">Service</span><Select name="service" blank="All services" defaultValue={params.service ?? ""} options={services} /></label>}
            {has("employee") && <label className="block"><span className="label">Employee</span><Select name="employee" blank="All employees" defaultValue={params.employee ?? ""} options={employees} /></label>}
            <button className="btn btn-primary self-end">Apply filters</button>
          </form>
        )}
      </div>
      <div className="card">
        {rows.length ? <Table columns={columns} rows={rows} /> : <Empty>No records match these filters.</Empty>}
        {rows.length > SHOWN && <p className="mt-2 text-sm text-slate-500">Showing the first {SHOWN} of {rows.length} rows. Export to get all of them.</p>}
      </div>
    </>
  );
}
