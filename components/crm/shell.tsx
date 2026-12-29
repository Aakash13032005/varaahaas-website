"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Boxes, Building2, CalendarDays, ChevronDown, ChevronsLeft, ChevronsRight, History, LayoutDashboard, LogOut,
  Menu, MessageSquare, Package, PhoneCall, Receipt, Scissors, Settings, ShieldCheck, UserCog, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/(crm)/admin/login/actions";

const ICONS = {
  dashboard: LayoutDashboard, enquiry: PhoneCall, appointments: CalendarDays, billing: Receipt, customers: Users,
  feedback: MessageSquare, products: Package, reports: BarChart3, services: Scissors, staff: UserCog, inventory: Boxes,
  expenses: Wallet, branches: Building2, users: ShieldCheck, audit: History, settings: Settings,
} satisfies Record<string, LucideIcon>;

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; children?: { href: string; label: string }[] };

export function Shell({ items, user, role, logo, name, children }: {
  items: NavItem[]; user: string; role: string; logo: string; name: string; children: React.ReactNode;
}) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [mini, setMini] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const within = (href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(href + "/"));

  return (
    <div className="min-h-screen">
      {drawer && <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside className={`no-print border-line fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r bg-white transition-all ${mini ? "lg:w-18" : "lg:w-64"} ${drawer ? "translate-x-0" : "invisible -translate-x-full lg:visible lg:translate-x-0"}`}>
        <div className="border-line flex items-center gap-2.5 border-b px-3 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" className="h-12 w-11 shrink-0 object-contain" />
          <div className={`text-brand-dark text-sm leading-tight font-bold ${mini ? "lg:hidden" : ""}`}>{name}</div>
          <button className="ml-auto p-2 lg:hidden" onClick={() => setDrawer(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2" aria-label="Admin">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = within(item.href);
            const open = !!item.children && !mini && (expanded === null ? active : expanded === item.href);
            const style = `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm ${active ? "bg-brand-light text-brand-dark font-semibold" : "text-slate-600 hover:bg-brand-light/40"} ${mini ? "lg:justify-center" : ""}`;
            return (
              <div key={item.href}>
                <div className="flex items-center">
                  <Link href={item.href} title={item.label} onClick={() => setDrawer(false)} className={`${style} flex-1`}>
                    <Icon size={18} className={`shrink-0 ${active ? "text-brand" : "text-accent"}`} />
                    <span className={mini ? "lg:hidden" : ""}>{item.label}</span>
                  </Link>
                  {item.children && !mini && (
                    <button onClick={() => setExpanded(open ? "" : item.href)} className="p-2 text-slate-400" aria-expanded={open} aria-label={`${item.label} submenu`}>
                      <ChevronDown size={16} className={open ? "rotate-180" : ""} />
                    </button>
                  )}
                </div>
                {open && (
                  <div className="border-line mt-0.5 ml-5 space-y-0.5 border-l pl-3">
                    {item.children!.map((child) => (
                      <Link key={child.href} href={child.href} onClick={() => setDrawer(false)}
                        className={`block rounded-md px-3 py-1.5 text-sm ${path === child.href ? "text-brand-dark font-semibold" : "text-slate-500 hover:text-brand"}`}>
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <button onClick={() => setMini(!mini)} className="border-line hidden items-center justify-center gap-2 border-t py-2.5 text-sm text-slate-500 hover:text-brand lg:flex" aria-label="Collapse menu">
          {mini ? <ChevronsRight size={18} /> : <><ChevronsLeft size={18} /> Collapse</>}
        </button>
      </aside>

      <div className={`app-main transition-all ${mini ? "lg:ml-18" : "lg:ml-64"}`}>
        <header className="no-print border-line sticky top-0 z-10 flex items-center gap-3 border-b bg-white px-4 py-2.5">
          <button className="btn btn-sm lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={18} /></button>
          <div className="ml-auto text-right leading-tight">
            <Link href="/admin/account" className="text-sm font-medium hover:underline">{user}</Link>
            <div className="text-xs text-slate-400">{role}</div>
          </div>
          <form action={logout}>
            <button className="btn btn-sm"><LogOut size={15} /> <span className="hidden sm:inline">Sign out</span></button>
          </form>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
