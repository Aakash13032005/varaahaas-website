import { formatSlot } from "./bookingConfig";

const DEFAULT_COUNTRY_CODE = process.env.NEXT_PUBLIC_WHATSAPP_COUNTRY_CODE || "91";

export function normalizeWhatsAppNumber(value) {
  if (!value) return "";
  let digits = String(value).replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10) digits = `${DEFAULT_COUNTRY_CODE}${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  const number = normalizeWhatsAppNumber(phone);
  const text = encodeURIComponent(message || "");
  return number ? `https://wa.me/${number}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function getPublicSiteUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function buildCustomerStatusUrl(token) {
  return `${getPublicSiteUrl()}/booking/status/${token}`;
}

export function newBookingMessage({ name, phone, service, date, time, token }) {
  const statusUrl = token ? buildCustomerStatusUrl(token) : "";
  return [
    "Hi Varaahaas 👋", "", "I have submitted a new appointment request.", "",
    `Name: ${name || "—"}`, `Phone: ${phone || "—"}`, `Service: ${service || "—"}`,
    `Date: ${date || "—"}`, `Time: ${formatSlot(time) || "—"}`,
    statusUrl ? `Booking status: ${statusUrl}` : "", "",
    "Please confirm my appointment. Thank you 💜"
  ].filter(Boolean).join("\n");
}

export function acceptedMessage(b) {
  return [
    `Hi ${b?.name || ""} 👋`, "", "Your Varaahaas appointment is CONFIRMED ✅", "",
    `Service: ${b?.service || "—"}`, `Date: ${b?.appointment_date || "—"}`,
    `Time: ${formatSlot(b?.appointment_time) || "—"}`,
    b?.public_token ? `Booking details: ${buildCustomerStatusUrl(b.public_token)}` : "", "",
    "We look forward to seeing you at Varaahaas 💜"
  ].filter(Boolean).join("\n");
}

export function rejectedMessage(b) {
  return [
    `Hi ${b?.name || ""} 👋`, "", "We could not accept your Varaahaas booking request this time.", "",
    `Service: ${b?.service || "—"}`,
    b?.public_token ? `Check status / choose another slot: ${buildCustomerStatusUrl(b.public_token)}` : "", "",
    "Please feel free to book another available time. 💜"
  ].filter(Boolean).join("\n");
}

export function suggestedSlotMessage(b) {
  return [
    `Hi ${b?.name || ""} 👋`, "", "Varaahaas has suggested a new appointment slot ✨", "",
    `Service: ${b?.service || "—"}`, `New date: ${b?.suggested_date || "—"}`,
    `New time: ${formatSlot(b?.suggested_time) || "—"}`,
    b?.public_token ? `Accept or decline here: ${buildCustomerStatusUrl(b.public_token)}` : "", "",
    "Please open the link and let us know if the new slot works for you. 💜"
  ].filter(Boolean).join("\n");
}

export function customerResponseMessage({ booking, action }) {
  const response = action === "accept" ? "ACCEPTED ✅" : "DECLINED ❌";
  return [
    "Hi Varaahaas 👋", "", `${booking?.name || "Customer"} has ${response} the suggested appointment slot.`, "",
    `Service: ${booking?.service || "—"}`, `Current date: ${booking?.appointment_date || "—"}`,
    `Current time: ${formatSlot(booking?.appointment_time) || "—"}`, "",
    "Please check the admin dashboard for the latest booking status."
  ].join("\n");
}
