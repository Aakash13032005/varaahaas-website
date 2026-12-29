import { can, requireUser } from "@/lib/crm/auth";
import type { Permission } from "@/lib/crm/constants";
import { salonSettings } from "@/lib/crm/data";
import { Shell, type NavItem } from "@/components/crm/shell";

type Entry = NavItem & { needs?: Permission[]; superOnly?: boolean };
const PRODUCTS = [
  { href: "/admin/products", label: "Current Stock" }, { href: "/admin/products/list", label: "Product List" },
  { href: "/admin/products/add-stock", label: "Add Stock" }, { href: "/admin/products/vendors", label: "Product Vendors" },
  { href: "/admin/products/use", label: "Use Product in Salon" },
];
const REPORTS = [
  { href: "/admin/reports/sales", label: "Sales Reports" }, { href: "/admin/reports/customers", label: "Customer Reports" },
  { href: "/admin/reports/appointments", label: "Appointment Reports" }, { href: "/admin/reports/employees", label: "Employee Reports" },
  { href: "/admin/reports/services", label: "Service Reports" },
];
const NAV: Entry[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/enquiries", label: "Enquiry", icon: "enquiry", needs: ["enquiries"] },
  { href: "/admin/appointments", label: "Appointments", icon: "appointments", needs: ["appointments"],
    children: [{ href: "/admin/appointments", label: "Calendar" }, { href: "/admin/appointments/availability", label: "Hours & Holidays" }] },
  { href: "/admin/billing", label: "Billing", icon: "billing", needs: ["billing"] },
  { href: "/admin/customers", label: "Clients / Customers", icon: "customers", needs: ["customers"] },
  { href: "/admin/feedback", label: "Feedbacks", icon: "feedback", needs: ["feedback"] },
  { href: "/admin/products", label: "Products", icon: "products", needs: ["inventory"], children: PRODUCTS },
  { href: "/admin/reports", label: "Reports", icon: "reports", needs: ["reports"], children: REPORTS },
  { href: "/admin/services", label: "Services", icon: "services" },
  { href: "/admin/staff", label: "Staff / Employees", icon: "staff", superOnly: true },
  { href: "/admin/inventory", label: "Inventory", icon: "inventory", needs: ["inventory"] },
  { href: "/admin/expenses", label: "Expenses", icon: "expenses", needs: ["expenses"] },
  { href: "/admin/branches", label: "Branches", icon: "branches", superOnly: true },
  { href: "/admin/users", label: "User Management", icon: "users", superOnly: true },
  { href: "/admin/audit", label: "Audit Logs", icon: "audit", superOnly: true },
  { href: "/admin/settings", label: "Settings", icon: "settings", superOnly: true },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const settings = await salonSettings();
  const items: NavItem[] = NAV.filter((i) => (i.superOnly ? me.isSuper : !i.needs || can(me, ...i.needs)))
    .map(({ href, label, icon, children: sub }) => ({ href, label, icon, children: sub }));
  // Everyone may see their own work, with or without the Reports permission.
  if (!can(me, "reports")) items.splice(items.findIndex((i) => i.href === "/admin/services"), 0, { href: "/admin/reports", label: "My Activity", icon: "reports" });
  return (
    <Shell items={items} user={me.full_name || me.email} role={me.isSuper ? "Super Admin" : "Admin / Employee"} logo={settings.logo} name={settings.salon_name}>
      {children}
    </Shell>
  );
}
