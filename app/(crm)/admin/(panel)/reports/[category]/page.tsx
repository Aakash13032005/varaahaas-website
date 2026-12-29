import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/crm/auth";
import { CATEGORIES, type Category } from "@/lib/crm/reports";
import { ReportView } from "../report-view";

export const metadata = { title: "Reports" };

export default async function Page({ params, searchParams }: {
  params: Promise<{ category: string }>; searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePerm("reports");
  const { category } = await params;
  if (!(category in CATEGORIES)) notFound();
  return <ReportView category={category as Category} searchParams={await searchParams} />;
}
