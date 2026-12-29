// Admin panel and database rules, in a real browser. Local database only; start from a fresh one.
//   sh tests/local/setup.sh && npm run build && npm start -- -p 3200
//   node --env-file=.env.local tests/admin.e2e.mjs
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const BASE = process.env.E2E_URL ?? "http://localhost:3200";
const SHOTS = process.env.E2E_SHOTS;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Local database only");
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false } };
const step = (s) => console.log("✓", s);

const day = new Date(Date.now() + 10 * 864e5);
if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
const date = day.toISOString().slice(0, 10);

const anon = createClient(url, key, opts);
const owner = createClient(url, key, opts);
assert.ifError((await owner.auth.signInWithPassword({ email: "varaahas@gmail.com", password: "Local-Test-2026" })).error);

const browser = await chromium.launch();
const problems = [];
async function open(viewport = { width: 1366, height: 900 }) {
  const page = await (await browser.newContext({ viewport, acceptDownloads: true })).newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text()}`));
  page.on("dialog", (d) => d.accept());
  return page;
}
const go = async (page, path) => {
  const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
  assert.ok(res.status() < 400, `${path} answered ${res.status()}`);
  return res;
};
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function signIn(page, who, password) {
  await go(page, "/admin/login");
  await page.getByLabel("Email or username").fill(who);
  await page.getByLabel("Password").fill(password);
  await button(page, "Sign in").click();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();
}

const page = await open();
await go(page, "/admin/billing");
assert.match(page.url(), /\/admin\/login$/);
await shot(page, "01-login");
await signIn(page, "varaahas@gmail.com", "Local-Test-2026");
step("signed-out visitors are sent to login; the existing admin signs in with their password");

const pages = [
  "", "enquiries", "enquiries/new", "appointments", "appointments?view=week", "appointments?view=month", "appointments?view=list&q=a",
  "appointments/new", "appointments/availability", "billing", "billing/new", "customers", "customers/new", "feedback",
  "products", "products/list", "products/add-stock", "products/vendors", "products/use", "reports",
  "reports/sales", "reports/customers", "reports/appointments", "reports/employees", "reports/services",
  "services", "staff", "staff/new", "inventory", "expenses", "branches", "users", "audit", "settings", "account",
];
for (const p of pages) {
  await go(page, `/admin/${p}`);
  await page.locator("main h1").first().waitFor();
  assert.equal(await page.getByText("Something went wrong").count(), 0, `error on /admin/${p}`);
}
await go(page, "/admin/team");
assert.match(page.url(), /\/admin\/users$/);
step(`all ${pages.length} admin pages open, and the old Team address leads to User Management`);

// Employees
for (const name of ["Asha", "Priya"]) {
  await go(page, "/admin/staff/new");
  await page.getByLabel("Employee Name *").fill(name);
  await button(page, "Save employee").click();
  await page.waitForURL(/\/admin\/staff\/[0-9a-f-]{36}$/);
}
step("employees added");

// Customer, and the duplicate phone rule
await go(page, "/admin/customers/new");
await page.getByLabel("Customer Name *").fill("Meena Test");
await page.getByLabel("Phone Number *").fill("9000000001");
await button(page, "Save customer").click();
await page.waitForURL(/\/admin\/customers\/[0-9a-f-]{36}$/);
await go(page, "/admin/customers/new");
await page.getByLabel("Customer Name *").fill("Someone Else");
await page.getByLabel("Phone Number *").fill("+91 90000 00001");
await button(page, "Save customer").click();
await page.getByText("already registered").waitFor();
step("customer added; the same phone number cannot be used twice");

// Appointments: one per free employee
async function book(employee) {
  await go(page, "/admin/appointments/new");
  await page.getByLabel("Search customer").fill("Meena");
  await page.getByRole("button", { name: /Meena Test/ }).click();
  await page.getByLabel("Appointment Date *").fill(date);
  await page.getByLabel("Appointment Time *").fill("11:00");
  const service = page.getByLabel("Service name");
  await service.selectOption({ index: 1 });
  await page.getByLabel("Assigned Employee").selectOption({ label: employee });
  await button(page, "Save appointment").click();
}
const free = async () => (await anon.rpc("get_available_slots", { p_date: date })).data.some((r) => r.slot_time.startsWith("11:00"));
await book("Asha");
await page.waitForURL(/\/admin\/appointments\/[0-9a-f-]{36}$/);
const first = page.url();
assert.ok(await free(), "the second employee is still bookable");
await book("Asha");
await page.getByText("already booked").waitFor();
await book("Priya");
await page.waitForURL(/\/admin\/appointments\/[0-9a-f-]{36}$/);
assert.ok(!(await free()), "both employees busy, so the website hides the slot");
const third = await anon.rpc("create_booking_public", { p_name: "Late", p_phone: "9000000009", p_email: null, p_service: "Hair", p_date: date, p_time: "11:00" });
assert.ok(third.error, "a third booking must be refused");
step("one booking per free employee per time slot, on the website and in the admin panel");

// Website request: accept it, which also creates the customer
const req = await anon.rpc("create_booking_public", { p_name: "Web Guest", p_phone: "9000000002", p_email: null, p_service: "Hair", p_date: date, p_time: "14:00" });
assert.ifError(req.error);
await go(page, `/admin/appointments/${req.data.booking_id}`);
await button(page, "Accept / Confirm").click();
await page.getByRole("button", { name: "WhatsApp confirmation" }).waitFor();
await page.getByRole("link", { name: "Customer profile →" }).waitFor();
await shot(page, "02-appointment");
await page.getByLabel("New date").fill(date);
await page.locator('select[name="time"] option[value="15:00"]').waitFor({ state: "attached" });
await page.locator('select[name="time"]').selectOption("15:00");
await button(page, "Suggest new slot").click();
await page.getByText("Waiting for the customer to answer").waitFor();
const answer = await anon.rpc("respond_to_suggested_slot", { p_token: req.data.public_token, p_action: "accept" });
assert.equal(answer.data.status, "Accepted");
step("website request: accept, WhatsApp, suggest a new time, customer accepts");

// Billing
await go(page, first.replace(BASE, ""));
await page.getByRole("link", { name: "Proceed to billing" }).click();
await page.getByTestId("bill-total").waitFor();
await page.getByLabel("Amount Paid (₹)").fill("100");
await button(page, "Generate bill").click();
await page.waitForURL(/\/admin\/billing\/[0-9a-f-]{36}$/);
const invoice = page.url().split("/").pop();
await page.getByRole("heading", { name: /Invoice VBS-\d{4}-00001/ }).waitFor();
await shot(page, "03-invoice");
const pdf = await page.request.get(`${BASE}/admin/billing/${invoice}/pdf`);
assert.equal((await pdf.body()).subarray(0, 4).toString(), "%PDF");
if (SHOTS) await (await import("node:fs/promises")).writeFile(`${SHOTS}/invoice.pdf`, await pdf.body());
await button(page, "Record payment").click();
await page.getByText("Status").last().waitFor();
await page.waitForFunction(() => document.querySelector('[data-testid="balance"]')?.textContent === "₹0");
step("appointment billed, part payment then balance paid, PDF downloads");

// Reports and exports
await go(page, "/admin/reports/customers?report=customer_export");
const csv = await (await page.request.get(`${BASE}/admin/export?report=customer_export&format=csv`)).text();
assert.equal(csv.replace("\uFEFF", "").split("\r\n")[0], "Customer Name,Phone Number,Date,Service Taken,Amount Paid");
assert.match(csv, /Meena Test/);
for (const report of ["sales_daily", "collections", "appointments_daily", "employee_performance", "services_popular"]) {
  for (const format of ["csv", "xlsx", "pdf"]) {
    const res = await page.request.get(`${BASE}/admin/export?report=${report}&format=${format}`);
    assert.equal(res.status(), 200, `${report} ${format}`);
  }
}
await shot(page, "04-report");
step("reports export as CSV, Excel and PDF with the required customer columns");

// Products and stock
await go(page, "/admin/products/vendors");
await page.getByLabel("Vendor name *").fill("Test Vendor");
await button(page, "Save vendor").click();
await page.getByRole("cell", { name: "Test Vendor" }).waitFor();
await go(page, "/admin/products/list");
await page.getByLabel("Product name *").fill("Test Shampoo");
await page.getByLabel("Vendor").selectOption({ label: "Test Vendor" });
await button(page, "Save product").click();
await page.getByRole("cell", { name: "Test Shampoo" }).waitFor();
for (const [path, quantity, submit] of [["add-stock", "10", "Add stock"], ["use", "3", "Record use"]]) {
  await go(page, `/admin/products/${path}`);
  await page.getByLabel("Product *").selectOption({ index: 1 });
  await page.getByLabel("Quantity *").fill(quantity);
  await button(page, submit).click();
  await page.getByRole("cell", { name: "Test Shampoo" }).waitFor();
}
await go(page, "/admin/products/use");
await page.getByLabel("Product *").selectOption({ index: 1 });
await page.getByLabel("Quantity *").fill("100");
await button(page, "Record use").click();
await page.getByText("not enough stock").waitFor();
assert.equal(Number((await owner.from("products").select("stock").single()).data.stock), 7);
step("vendor, product, stock in and use in salon; stock cannot go below zero");

// Holidays and settings
await go(page, "/admin/appointments/availability");
await page.getByLabel("Date to block").fill(date);
await button(page, "Block date").click();
await page.getByText("Date blocked.").waitFor();
assert.equal((await anon.rpc("get_available_slots", { p_date: date })).data.length, 0);
await button(page, "Remove").click();
await page.getByText("No blocked dates.").waitFor();
await go(page, "/admin/settings");
await page.getByLabel("Phone").fill("9876500000");
await page.getByLabel("Logo (PNG or JPG, under 300 KB)").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await readFile("public/varaahaas-logo-crm.png") });
await button(page, "Save settings").click();
await page.getByText("Settings saved.").waitFor();
assert.equal((await page.request.get(`${BASE}/admin/billing/${invoice}/pdf`)).status(), 200);
step("holiday blocks the website; settings and logo saved");

// A second user with limited access
await go(page, "/admin/users");
await page.getByLabel("Email *").fill("stylist@local.test");
await page.getByLabel("Password (only for a brand new login)").fill("Stylist-Test-2026");
await page.getByLabel("Name", { exact: true }).fill("Stylist");
await page.getByLabel("Username (optional)").fill("stylist");
for (const label of ["Customer Management", "Billing & payments", "Enquiries", "Feedback"]) await page.getByLabel(label).uncheck();
await button(page, "Add user").click();
await page.waitForURL(/\/admin\/users\/[0-9a-f-]{36}$/);
const staffPage = await open();
await signIn(staffPage, "stylist", "Stylist-Test-2026");
const nav = staffPage.getByRole("navigation", { name: "Admin" });
await nav.getByRole("link", { name: "Appointments" }).waitFor();
for (const hidden of ["Billing", "Clients / Customers", "User Management", "Settings"]) {
  assert.equal(await nav.getByRole("link", { name: hidden }).count(), 0, `${hidden} should be hidden`);
}
for (const p of ["billing", "users", "settings", "reports/sales", "customers"]) {
  await go(staffPage, `/admin/${p}`);
  assert.match(staffPage.url(), /denied=1/, `${p} must be refused`);
}
assert.equal((await staffPage.request.get(`${BASE}/admin/export?report=sales_daily&format=csv`)).status(), 403);
assert.equal((await staffPage.request.get(`${BASE}/admin/billing/${invoice}/pdf`)).status(), 403);
const staff = createClient(url, key, opts);
assert.ifError((await staff.auth.signInWithPassword({ email: "stylist@local.test", password: "Stylist-Test-2026" })).error);
for (const table of ["invoices", "payments", "expenses", "employee_private", "admin_audit_log"]) {
  assert.equal(((await staff.from(table).select("*")).data ?? []).length, 0, `${table} must be hidden`);
}
// The customer directory is shared for booking, but only Customer Management may change it.
assert.ok((await staff.from("customers").insert({ name: "Nope", phone: "9000000077" })).error);
assert.equal((await staff.from("customers").update({ name: "Nope" }).eq("phone", "9000000001").select()).data?.length ?? 0, 0);
assert.ok((await staff.from("admin_members").update({ role: "owner" }).eq("email", "stylist@local.test").select()).data?.length !== 1);
assert.ok((await staff.rpc("owner_add_admin", { p_email: "stylist@local.test", p_role: "owner" })).error);
step("a limited user sees only their modules, and the database refuses the rest");

await button(page, "Deactivate account").click();
await page.getByText("Account deactivated").waitFor();
assert.equal((await staff.from("bookings").select("id")).data.length, 0);
step("deactivated account loses access immediately");

// Enquiry, conversion to customer, feedback, expense, branch and bill editing
await go(page, "/admin/enquiries/new");
await page.getByLabel("Customer Name *").fill("Enquiry Person");
await page.getByLabel("Contact Number *").fill("9000000003");
await button(page, "Save enquiry").click();
await page.waitForURL(/\/admin\/enquiries$/);
await page.getByRole("link", { name: "Enquiry Person" }).click();
await button(page, "Convert to customer").click();
await page.waitForURL(/\/admin\/customers\/[0-9a-f-]{36}$/);
await go(page, "/admin/feedback");
await page.getByLabel("Search customer").fill("Meena");
await page.getByRole("button", { name: /Meena Test/ }).click();
await page.getByLabel("Comments").fill("Lovely service");
await button(page, "Save feedback").click();
await page.getByRole("listitem").filter({ hasText: "Lovely service" }).waitFor();
await go(page, "/admin/expenses");
await page.getByLabel("Category").fill("Rent");
await page.getByLabel("Amount (₹)").fill("500");
await button(page, "Add expense").click();
await page.getByRole("cell", { name: "Rent" }).waitFor();
await go(page, "/admin/branches");
await page.getByLabel("Branch name").fill("Second Branch");
await button(page, "Add branch").click();
await page.getByRole("cell", { name: "Second Branch" }).waitFor();
await go(page, `/admin/billing/${invoice}/edit`);
await page.getByLabel("Bill discount (₹)").fill("50");
await button(page, "Save changes").click();
// The bill is already paid in full, so lowering its total must be refused.
await page.getByText("less than the amount already paid").waitFor();
step("enquiry converted to customer; feedback, expense and branch saved; a paid bill cannot be reduced below what was paid");

// Password reset by email (local mail catcher)
const reset = await open();
await go(reset, "/admin/forgot-password");
await reset.getByLabel("Admin email").fill("varaahas@gmail.com");
await button(reset, "Send reset link").click();
await reset.getByText("recovery link has been sent").waitFor();
const MAIL = "http://127.0.0.1:54324/api/v1";
const { messages } = await (await fetch(`${MAIL}/messages`)).json();
const mail = await (await fetch(`${MAIL}/message/${messages[0].ID}`)).json();
await reset.goto(mail.Text.match(/https?:\/\/[^\s)]+verify[^\s)]+/)[0], { waitUntil: "networkidle" });
await reset.getByLabel("New password", { exact: true }).fill("Changed-Test-2026");
await reset.getByLabel("Repeat new password").fill("Changed-Test-2026");
await button(reset, "Update password").click();
await reset.getByText("Password updated.").waitFor();
// Changing the password ends the other sessions, so sign in again with the new one.
await page.context().clearCookies();
await signIn(page, "varaahas@gmail.com", "Changed-Test-2026");
step("forgot password: emailed link sets a new password");

await go(page, "/admin/audit");
await page.getByRole("cell", { name: "varaahas@gmail.com" }).first().waitFor();
await shot(page, "05-audit");
for (const [p, name] of [["", "06-dashboard"], ["services", "07-services"], ["appointments", "08-calendar"]]) {
  await go(page, `/admin/${p}`);
  await page.waitForTimeout(600);
  await shot(page, name);
}
const phone = await open({ width: 390, height: 800 });
await signIn(phone, "varaahas@gmail.com", "Changed-Test-2026");
await phone.waitForTimeout(2500);
await shot(phone, "09-mobile");
await button(phone, "Open menu").click();
await phone.getByRole("link", { name: "Billing" }).click();
await phone.getByRole("heading", { name: "Billing" }).waitFor();
assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "page must not scroll sideways");
step("audit log recorded; mobile menu works");

await browser.close();
assert.deepEqual(problems.filter((p) => !/favicon/.test(p)), []);
console.log("Admin checks passed.");
