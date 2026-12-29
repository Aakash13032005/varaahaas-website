import Link from "next/link";
import { can, requireUser } from "@/lib/crm/auth";
import { CATEGORIES, readParams, reportsIn, type Category } from "@/lib/crm/reports";
import { PageHeader } from "@/components/crm/ui";
import { MyActivity } from "./report-view";

export const metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireUser();
  const sp = await searchParams;
  if (!can(me, "reports")) {
    const { from, to } = readParams(sp);
    return <MyActivity from={from} to={to} />;
  }
  return (
    <>
      <PageHeader title="Reports" subtitle="Export any report as CSV, Excel or PDF, or print it." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(CATEGORIES) as Category[]).map((key) => (
          <Link key={key} href={`/admin/reports/${key}`} className="card hover:border-accent transition">
            <h2 className="text-brand-dark font-semibold">{CATEGORIES[key].title}</h2>
            <p className="mt-1 text-sm text-slate-500">{reportsIn(key).map(([, r]) => r.title).join(", ")}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
