import { isoDate } from "./format";

type Filter = "customer" | "phone" | "service" | "employee";
type Def = { group: string; title: string; filters?: Filter[]; noDates?: boolean };

export const REPORTS: Record<string, Def> = {
  customer_export: { group: "Customer Export", title: "Customer Transaction Export", filters: ["customer", "phone", "service", "employee"] },
  sales_daily: { group: "Sales", title: "Daily Sales" },
  sales_weekly: { group: "Sales", title: "Weekly Sales" },
  sales_monthly: { group: "Sales", title: "Monthly Sales" },
  sales_yearly: { group: "Sales", title: "Yearly Sales" },
  sales_range: { group: "Sales", title: "Sales by Date Range (bills)", filters: ["customer", "phone"] },
  collections: { group: "Sales", title: "Total Amount Collected" },
  pending: { group: "Sales", title: "Pending Payments" },
  customers_all: { group: "Customers", title: "Complete Customer List", filters: ["customer", "phone"], noDates: true },
  customers_new: { group: "Customers", title: "New Customers", filters: ["customer", "phone"] },
  customers_existing: { group: "Customers", title: "Existing Customers (registered before start date)", filters: ["customer", "phone"] },
  customers_frequent: { group: "Customers", title: "Most Frequent Customers", noDates: true },
  customer_visits: { group: "Customers", title: "Customer Visit History", filters: ["customer", "phone"] },
  appointments_daily: { group: "Appointments", title: "Daily Appointments", filters: ["employee"] },
  appointments_monthly: { group: "Appointments", title: "Monthly Appointments", filters: ["employee"] },
  appointments_completed: { group: "Appointments", title: "Completed Appointments", filters: ["employee"] },
  appointments_cancelled: { group: "Appointments", title: "Cancelled Appointments", filters: ["employee"] },
  appointments_employee: { group: "Appointments", title: "Employee-wise Appointments", filters: ["employee"] },
  services_popular: { group: "Services", title: "Most Popular Services", filters: ["service"] },
  services_revenue: { group: "Services", title: "Service-wise Revenue", filters: ["service"] },
  category_revenue: { group: "Services", title: "Category-wise Revenue" },
  employee_sales: { group: "Employees", title: "Employee-wise Sales", filters: ["employee"] },
  employee_services: { group: "Employees", title: "Employee-wise Services Completed", filters: ["employee", "service"] },
  employee_performance: { group: "Employees", title: "Employee Performance", filters: ["employee"] },
};

/** The Reports submenu: each page offers the reports of its groups. */
export const CATEGORIES = {
  sales: { title: "Sales Reports", groups: ["Sales"] },
  customers: { title: "Customer Reports", groups: ["Customer Export", "Customers"] },
  appointments: { title: "Appointment Reports", groups: ["Appointments"] },
  employees: { title: "Employee Reports", groups: ["Employees"] },
  services: { title: "Service Reports", groups: ["Services"] },
} as const;
export type Category = keyof typeof CATEGORIES;
export const reportsIn = (category: Category) =>
  Object.entries(REPORTS).filter(([, r]) => (CATEGORIES[category].groups as readonly string[]).includes(r.group));

export type Column = { key: string; label: string; kind: "text" | "money" | "number" | "date" };

const MONEY = ["gross", "discount", "tax", "sales", "paid", "pending", "total_paid", "amount", "amount_paid", "spent", "revenue", "value"];
const NUMBERS = ["bills", "visits", "times_taken", "times_done", "services", "customers_served", "appointments_completed", "completed", "cancelled", "no_show"];
const DATES = ["period", "date", "registered", "last_visit"];
const LABELS: Record<string, string> = {
  customer_id: "Customer ID", phone: "Phone Number", invoice: "Invoice No.", paid: "Paid", date_time: "Date & Time",
};

export function columnsFor(report: string, keys: string[]): Column[] {
  if (report === "customer_export") {
    // These five headings and their order are fixed by the salon's requirement.
    return [
      { key: "customer_name", label: "Customer Name", kind: "text" },
      { key: "phone_number", label: "Phone Number", kind: "text" },
      { key: "date", label: "Date", kind: "date" },
      { key: "service_taken", label: "Service Taken", kind: "text" },
      { key: "amount_paid", label: "Amount Paid", kind: "money" },
    ];
  }
  return keys.map((key) => {
    // "total" and "services" mean a count in some reports and money or text in others.
    const isCount = NUMBERS.includes(key) || (key === "total" && report.startsWith("appointments"));
    const kind = key === "services" && (report === "customer_visits" || report.startsWith("appointments")) ? "text"
      : DATES.includes(key) ? "date" : isCount ? "number" : MONEY.includes(key) || key === "total" ? "money" : "text";
    const label = LABELS[key] ?? key.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
    return { key, label, kind };
  });
}

/** Key order of each report, since JSON objects from Postgres do not keep it. */
const ORDER: Record<string, string> = {
  sales: "period bills gross discount tax sales paid pending",
  sales_range: "date invoice customer phone total paid pending status",
  collections: "date invoice customer phone method reference amount",
  pending: "date invoice customer phone total paid pending",
  customers: "customer_id name phone email registered visits spent last_visit",
  customer_visits: "date customer phone services invoice amount paid",
  appointments_period: "period total completed cancelled no_show",
  appointments_list: "date_time customer phone employee services notes",
  appointments_employee: "employee total completed cancelled no_show",
  services: "service category times_taken revenue paid",
  category_revenue: "category services revenue paid",
  employee_sales: "employee bills services sales paid",
  employee_services: "employee service times_done value",
  employee_performance: "employee appointments_completed services customers_served sales",
};

export function keyOrder(report: string): string[] {
  const group =
    ORDER[report] ? report
    : /^sales_(daily|weekly|monthly|yearly)$/.test(report) ? "sales"
    : /^customers_/.test(report) ? "customers"
    : /^appointments_(daily|monthly)$/.test(report) ? "appointments_period"
    : /^appointments_(completed|cancelled)$/.test(report) ? "appointments_list"
    : "services";
  return ORDER[group]?.split(" ") ?? [];
}

export type ReportParams = { report: string; from: string; to: string; customer?: string; phone?: string; service?: string; employee?: string };

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isId = (s?: string) => !!s && /^[0-9a-f-]{36}$/i.test(s);

export function readParams(sp: Record<string, string | undefined>): ReportParams {
  const report = sp.report && REPORTS[sp.report] ? sp.report : "sales_daily";
  return {
    report,
    from: isDate(sp.from) ? sp.from! : isoDate().slice(0, 8) + "01",
    to: isDate(sp.to) ? sp.to! : isoDate(),
    customer: sp.customer || undefined,
    phone: sp.phone || undefined,
    service: isId(sp.service) ? sp.service : undefined,
    employee: isId(sp.employee) ? sp.employee : undefined,
  };
}

export const rpcArgs = (p: ReportParams) => ({
  p_report: p.report, p_from: p.from, p_to: p.to,
  p_customer: p.customer ?? null, p_phone: p.phone ?? null, p_service: p.service ?? null, p_employee: p.employee ?? null,
});
