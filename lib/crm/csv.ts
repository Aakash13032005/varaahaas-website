/** Quotes a CSV cell and stops spreadsheet programs from running typed text as a formula. */
export function csvCell(value: unknown) {
  let s = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
