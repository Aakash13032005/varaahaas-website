export const BOOKING_CONFIG = {
  timezone: "Asia/Kolkata",
  slotMinutes: 30,
  defaultOpeningText: "Mon–Sat, 10:00 AM–8:00 PM",
  closedDayText: "Sunday closed"
};

export function formatSlot(time) {
  if (!time) return "";
  const [hourText, minute = "00"] = String(time).slice(0, 5).split(":");
  const hour = Number(hourText);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${suffix}`;
}
