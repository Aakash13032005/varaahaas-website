"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { label: string; value: number };
const rupees = (v: unknown) => "₹" + Number(v).toLocaleString("en-IN");
const compact = (v: number) => new Intl.NumberFormat("en-IN", { notation: "compact" }).format(v);

export function Chart({ data, kind, currency, name }: { data: Point[]; kind: "area" | "bar" | "line" | "hbar"; currency?: boolean; name: string }) {
  if (!data.length || data.every((d) => !Number(d.value))) {
    return <p className="grid h-56 place-items-center text-sm text-slate-400">No data yet</p>;
  }
  const points = data.map((d) => ({ label: d.label, value: Number(d.value) }));
  const tip = <Tooltip formatter={(v) => (currency ? rupees(v) : String(v))} />;
  const grid = <CartesianGrid strokeDasharray="3 3" stroke="#e8e5f4" vertical={false} />;
  const axis = { tick: { fontSize: 11, fill: "#64748b" }, tickLine: false, axisLine: false } as const;
  const y = <YAxis {...axis} width={44} tickFormatter={compact} allowDecimals={false} />;
  return (
    <div className="h-56" role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%">
        {kind === "area" ? (
          <AreaChart data={points}>{grid}<XAxis dataKey="label" {...axis} />{y}{tip}
            <Area dataKey="value" name={name} stroke="#7251d6" fill="#ede9fe" strokeWidth={2} /></AreaChart>
        ) : kind === "line" ? (
          <LineChart data={points}>{grid}<XAxis dataKey="label" {...axis} />{y}{tip}
            <Line dataKey="value" name={name} stroke="#a78bfa" strokeWidth={2.5} /></LineChart>
        ) : kind === "bar" ? (
          <BarChart data={points}>{grid}<XAxis dataKey="label" {...axis} />{y}{tip}
            <Bar dataKey="value" name={name} fill="#a78bfa" radius={[4, 4, 0, 0]} /></BarChart>
        ) : (
          <BarChart data={points} layout="vertical">
            <XAxis type="number" {...axis} tickFormatter={compact} allowDecimals={false} />
            <YAxis type="category" dataKey="label" {...axis} width={110} />{tip}
            <Bar dataKey="value" name={name} fill="#7251d6" radius={[0, 4, 4, 0]} /></BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
