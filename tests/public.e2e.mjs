// The public website must keep working. Local database only.
//   sh tests/local/setup.sh && npm run build && npm start -- -p 3200
//   node --env-file=.env.local tests/public.e2e.mjs
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";

const BASE = process.env.E2E_URL ?? "http://localhost:3200";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Local database only");
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const opts = { auth: { persistSession: false } };
const step = (s) => console.log("✓", s);

const anon = createClient(url, key, opts);
const direct = await anon.from("bookings").insert({ name: "x", phone: "1", service: "Hair", appointment_date: "2030-01-06", appointment_time: "03:00" });
assert.ok(direct.error, "direct insert must be refused");
step("direct insert into bookings is refused");

const owner = createClient(url, key, opts);
assert.ifError((await owner.auth.signInWithPassword({ email: "varaahas@gmail.com", password: "Local-Test-2026" })).error);

// First Monday–Saturday at least a week ahead.
const day = new Date(Date.now() + 7 * 864e5);
if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
const date = day.toISOString().slice(0, 10);

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on("pageerror", (e) => problems.push(e.message));
page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()} ${m.text()}`));
const go = (path) => page.goto(BASE + path, { waitUntil: "networkidle" });

for (const [path, text] of [["/", "Redefined"], ["/services", "Gold Facial"], ["/booking", "Choose an available date"]]) {
  await go(path);
  await page.getByText(text).first().waitFor();
}
step("home, services and booking pages load");

await page.locator('input[name="name"]').fill("Public Visitor");
await page.locator('input[name="phone"]').fill("9123456780");
await page.locator('select[name="service"]').selectOption("Hair");
await page.locator('input[name="date"]').fill(date);
await page.getByRole("button", { name: "11:00 AM" }).click();
await page.getByRole("button", { name: "Send Booking Request" }).click();
await page.getByText("Booking request sent!").waitFor();
const statusHref = await page.getByRole("link", { name: "Check Status" }).getAttribute("href");
step("visitor can book a slot");

await go(new URL(statusHref).pathname);
await page.getByText("waiting for confirmation").waitFor();
step("private status link shows Pending");

const slots = (await owner.rpc("get_available_slots", { p_date: date })).data.map((r) => r.slot_time.slice(0, 5));
const { data: booking } = await owner.from("bookings").select("id").eq("phone", "9123456780").single();
assert.ifError((await owner.rpc("admin_suggest_booking_slot", { p_booking_id: booking.id, p_date: date, p_time: "15:00" })).error);
await go(new URL(statusHref).pathname);
await page.getByRole("button", { name: "Accept New Slot" }).click();
await page.getByText("Your appointment is confirmed.").waitFor();
step("salon suggests a new slot and the customer accepts it");

await browser.close();
assert.deepEqual(problems.filter((p) => !/favicon/.test(p)), []);
console.log("Public website checks passed.", slots.length, "slots were open.");
