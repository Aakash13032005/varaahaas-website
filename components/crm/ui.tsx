import Link from "next/link";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-navy sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={wide ? "col-span-full block" : "block"}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

type Options = Record<string, string> | { id: string; name: string }[] | readonly string[];

export function Select({ options, blank, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: Options; blank?: string }) {
  const entries: [string, string][] = Array.isArray(options)
    ? options.map((o) => (typeof o === "string" ? [o, o] : [o.id, o.name]))
    : Object.entries(options);
  return (
    <select className="input" {...props}>
      {blank !== undefined && <option value="">{blank}</option>}
      {entries.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );
}

const TONES: Record<string, string> = {
  paid: "bg-green-100 text-green-800", completed: "bg-green-100 text-green-800", converted: "bg-green-100 text-green-800",
  active: "bg-green-100 text-green-800",
  partial: "bg-amber-100 text-amber-800", pending: "bg-amber-100 text-amber-800", follow_up: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800", new: "bg-blue-100 text-blue-800",
  checked_in: "bg-brand-light text-brand-dark", in_progress: "bg-brand-light text-brand-dark",
  accepted: "bg-blue-100 text-blue-800", new_slot_suggested: "bg-brand-light text-brand-dark",
  rejected: "bg-red-100 text-red-800", cancelled: "bg-red-100 text-red-800", no_show: "bg-red-100 text-red-800", inactive: "bg-slate-200 text-slate-600",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[value.toLowerCase().replaceAll(" ", "_")] ?? "bg-slate-100 text-slate-700"}`}>{label ?? value}</span>;
}

export function Empty({ children = "Nothing here yet." }: { children?: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-slate-400">{children}</p>;
}

export function Pager({ page, total, size, params }: { page: number; total: number; size: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const href = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...params, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `?${q}`;
  };
  return (
    <div className="no-print mt-3 flex items-center justify-between text-sm text-slate-500">
      <span>{total} record{total === 1 ? "" : "s"} · page {page} of {pages}</span>
      <span className="flex gap-2">
        {page > 1 && <Link className="btn btn-sm" href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className="btn btn-sm" href={href(page + 1)}>Next</Link>}
      </span>
    </div>
  );
}
