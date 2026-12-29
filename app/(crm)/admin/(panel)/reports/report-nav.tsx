"use client";
import { useRouter } from "next/navigation";

export function ReportNav({ category, current, choices }: { category: string; current: string; choices: string[][] }) {
  const router = useRouter();
  return (
    <select className="input sm:max-w-md" value={current} aria-label="Choose report" onChange={(e) => router.push(`/admin/reports/${category}?report=${e.target.value}`)}>
      {choices.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
  );
}
