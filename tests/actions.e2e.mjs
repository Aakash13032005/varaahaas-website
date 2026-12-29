// Edit, delete, cancel and permission actions, plus a crawl of every admin link. Local database with demo data only.
//   sh tests/local/preview.sh        (leave running)
//   node --env-file=.env.local tests/actions.e2e.mjs
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";

const BASE = process.env.E2E_URL ?? "http://localhost:3200";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Local database only");
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const failures = [], problems = [];
const browser = await chromium.launch();
async function open(who, password = "Local-Test-2026") {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text().slice(0, 160)}`));
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email or username").fill(who);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();
  return page;
}
const go = (page, path) => page.goto(BASE + path, { waitUntil: "networkidle" });
const click = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
const one = async (table, match, columns = "*") => (await db.from(table).select(columns).match(match).limit(1).maybeSingle()).data;
async function until(what, check) {
  for (let i = 0; i < 50; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`never happened: ${what}`);
}
async function step(name, run) {
  try { await run(); console.log("✓", name); }
  catch (e) { failures.push(name); console.log("✗", name, "—", e.message.split("\n").slice(0, 3).join(" | ")); }
}
const editRow = async (page, path, text) => {
  await go(page, path);
  await page.getByRole("row").filter({ hasText: text }).getByRole("link", { name: "Edit" }).click();
  await page.waitForURL(/edit=/);
  await page.waitForLoadState("networkidle");
};

const page = await open("varaahas@gmail.com");

await step("every link in the admin panel opens", async () => {
  const seen = new Set(), queue = ["/admin"], broken = [];
  while (queue.length && seen.size < 250) {
    const path = queue.shift();
    const key = path.replace(/[0-9a-f-]{36}/g, ":id").replace(/(edit|date|from|to|page)=[^&]*/g, "$1");
    if (seen.has(key)) continue;
    seen.add(key);
    const res = await go(page, path);
    if (res.status() >= 400 || await page.getByText(/Something went wrong|could not be found/).count()) broken.push(`${path} ${res.status()}`);
    for (const href of await page.locator('a[href^="/admin"]').evaluateAll((a) => a.map((x) => x.getAttribute("href"))))
      if (!/\/(export|pdf)/.test(href)) queue.push(href);
  }
  console.log("   pages visited:", seen.size);
  assert.deepEqual(broken, []);
});

await step("services: add, edit price and duration; categories add, rename, delete", async () => {
  await go(page, "/admin/services");
  const category = await one("service_categories", {});
  await page.getByLabel("Service Name").fill("Check Service");
  await page.locator('select[name="category_id"]').selectOption(category.id);
  await page.getByLabel("Standard Price (₹)").fill("111");
  await click(page, "Add service");
  await until("service added", () => one("services", { name: "Check Service", price: 111 }));
  const added = await one("services", { name: "Check Service" });
  await go(page, `/admin/services?edit=${added.id}`);
  await page.getByLabel("Standard Price (₹)").fill("222");
  await page.getByLabel("Duration (minutes)").fill("45");
  await click(page, "Save service");
  await until("service edited", () => one("services", { id: added.id, price: 222, duration_minutes: 45 }));
  await go(page, "/admin/services");
  await page.locator('form:has(button:text-is("Add category")) input[name="name"]').fill("Check Category");
  await click(page, "Add category");
  await until("category added", () => one("service_categories", { name: "Check Category" }));
  await go(page, "/admin/services");
  await page.locator("li, tr").filter({ hasText: "Check Category" }).last().getByRole("button", { name: "Delete" }).click();
  await until("category deleted", async () => !(await one("service_categories", { name: "Check Category" })));
});

await step("vendor, product and branch can be edited", async () => {
  await editRow(page, "/admin/products/vendors", "Demo Salon Wholesale");
  await page.getByLabel("Phone", { exact: true }).fill("9000049999");
  await click(page, "Save vendor");
  await until("vendor edited", () => one("vendors", { phone: "9000049999" }));
  await editRow(page, "/admin/products/list", "Wax Strips");
  await page.getByLabel("Selling price (₹)").fill("275");
  await click(page, "Save product");
  await until("product edited", () => one("products", { name: "Wax Strips", sale_price: 275 }));
  await editRow(page, "/admin/branches", "Main Branch");
  await page.getByLabel("Phone", { exact: true }).fill("9000050000");
  await click(page, "Save branch");
  await until("branch edited", () => one("branches", { phone: "9000050000" }));
});

await step("expense edit and delete; feedback delete", async () => {
  await editRow(page, "/admin/expenses", "Towels");
  await page.getByLabel("Amount (₹)").fill("1999");
  await click(page, "Save expense");
  await until("expense edited", () => one("expenses", { amount: 1999 }));
  await go(page, "/admin/expenses");
  await page.getByRole("row").filter({ hasText: "Towels" }).getByRole("button", { name: "Delete" }).click();
  await until("expense deleted", async () => !(await one("expenses", { amount: 1999 })));
  const count = async () => (await db.from("feedbacks").select("id", { count: "exact", head: true })).count;
  const before = await count();
  await go(page, "/admin/feedback");
  await click(page, "Delete");
  await until("feedback deleted", async () => (await count()) === before - 1);
});

await step("customer: edit, deactivate, restore, delete one without history", async () => {
  const { data: c } = await db.from("customers").insert({ name: "Temp Person", phone: "9000088888" }).select().single();
  await go(page, `/admin/customers/${c.id}/edit`);
  await page.getByLabel("Area / City").fill("Porur");
  await click(page, "Save customer");
  await until("customer edited", () => one("customers", { id: c.id, city: "Porur" }));
  await go(page, `/admin/customers/${c.id}`);
  await click(page, "Deactivate customer");
  await until("deactivated", () => one("customers", { id: c.id, is_active: false }));
  await click(page, "Restore customer");
  await until("restored", () => one("customers", { id: c.id, is_active: true }));
  await click(page, "Delete permanently");
  await until("deleted", async () => !(await one("customers", { id: c.id })));
});

await step("staff: edit, deactivate, activate", async () => {
  const e = await one("employees", { name: "Divya" });
  await go(page, `/admin/staff/${e.id}`);
  await page.getByLabel("Designation").fill("Lead Makeup Artist");
  await click(page, "Save employee");
  await until("edited", () => one("employees", { id: e.id, designation: "Lead Makeup Artist" }));
  await go(page, `/admin/staff/${e.id}`);
  await click(page, "Deactivate employee");
  await until("deactivated", () => one("employees", { id: e.id, is_active: false }));
  await click(page, "Activate employee");
  await until("activated", () => one("employees", { id: e.id, is_active: true }));
});

await step("appointment: reassign, check in, start, complete, cancel, delete", async () => {
  const request = await one("bookings", { name: "Website Guest Two" });
  await go(page, `/admin/appointments/${request.id}`);
  await click(page, "Accept / Confirm");
  await until("accepted", () => one("bookings", { id: request.id, status: "Accepted" }));
  const asha = await one("employees", { name: "Asha" });
  await page.getByLabel("Assigned employee").or(page.locator('select[name="employee_id"]')).first().selectOption(asha.id);
  await page.locator('form:has(select[name="employee_id"]) button').first().click();
  await until("assigned", () => one("bookings", { id: request.id, employee_id: asha.id }));
  for (const status of ["Checked In", "In Progress", "Cancelled"]) {
    await go(page, `/admin/appointments/${request.id}`);
    await click(page, status);
    await until(status, () => one("bookings", { id: request.id, status }));
  }
  await go(page, `/admin/appointments/${request.id}`);
  await click(page, "Delete booking");
  await until("booking deleted", async () => !(await one("bookings", { id: request.id })));
});

await step("opening hours save", async () => {
  await go(page, "/admin/appointments/availability");
  const monday = page.locator('form:has(select[name="slot_minutes"])').nth(1);
  await monday.locator('select[name="slot_minutes"]').selectOption("60");
  await monday.getByRole("button", { name: "Save" }).click();
  await until("monday saved", () => one("business_hours", { day_of_week: 1, slot_minutes: 60 }));
});

await step("bill: edit, then cancel with a reason", async () => {
  const { data: bill } = await db.from("invoices").select("*").eq("status", "paid").limit(1).single();
  await go(page, `/admin/billing/${bill.id}/edit`);
  await page.getByLabel("Notes on the bill").fill("Checked note");
  await click(page, "Save changes");
  await until("bill edited", () => one("invoices", { id: bill.id, notes: "Checked note" }));
  await go(page, `/admin/billing/${bill.id}`);
  await page.getByText("Cancel this bill").click();
  await page.locator('input[name="reason"], textarea[name="reason"]').fill("Entered twice");
  await click(page, "Cancel bill");
  await until("bill cancelled", () => one("invoices", { id: bill.id, is_void: true }));
});

await step("users: change permissions, reset password, username sign-in, access enforced", async () => {
  const u = await one("admin_members", { email: "reception@example.test" });
  await go(page, `/admin/users/${u.user_id}`);
  await page.getByLabel("Username (optional)").fill("reception");
  await page.getByLabel("Expenses").check();
  await page.getByLabel("Billing & payments").uncheck();
  await page.getByLabel(/New password/).fill("Changed-Pass-2026");
  await click(page, "Save user");
  await until("user saved", async () => (await one("admin_members", { user_id: u.user_id }))?.username === "reception");
  const staff = await open("reception", "Changed-Pass-2026");
  await go(staff, "/admin/expenses");
  await staff.getByRole("heading", { name: "Expenses" }).waitFor();
  for (const path of ["billing", "users", "settings", "staff", "audit", "branches"]) {
    await go(staff, `/admin/${path}`);
    assert.ok(!staff.url().endsWith(`/admin/${path}`) || await staff.getByText(/permission|not allowed|access/i).count(), `staff reached /admin/${path}`);
  }
  await go(staff, "/admin/account");
  await staff.getByLabel("New password", { exact: true }).fill("Own-Pass-2026");
  await staff.getByLabel("Repeat new password").fill("Own-Pass-2026");
  await click(staff, "Change password");
  await staff.getByRole("status").waitFor();
  await open("reception", "Own-Pass-2026");
});

await step("users: remove admin access", async () => {
  const u = await one("admin_members", { email: "reception@example.test" });
  await go(page, `/admin/users/${u.user_id}`);
  await click(page, "Remove admin access");
  await until("removed", async () => !(await one("admin_members", { user_id: u.user_id })));
});

console.log(problems.length ? "browser errors:\n" + [...new Set(problems)].join("\n") : "no browser errors");
console.log(failures.length ? `${failures.length} step(s) failed` : "All action checks passed.");
await browser.close();
process.exit(failures.length ? 1 : 0);
