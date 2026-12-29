import { BRAND } from "@/lib/crm/brand";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="from-brand-light to-canvas grid min-h-screen place-items-center bg-gradient-to-b p-4">
      <div className="border-line w-full max-w-sm rounded-2xl border bg-white p-7 shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt="" className="mx-auto h-28 object-contain" />
        <h1 className="text-brand-dark mt-2 text-center text-lg font-bold uppercase">{BRAND.name}</h1>
        <p className="mb-5 text-center text-sm text-slate-500">{title}</p>
        {children}
      </div>
    </main>
  );
}
