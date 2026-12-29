import { TIMEZONE } from "./constants";

export const money = (n: number | string | null | undefined, symbol = "₹") =>
  symbol + Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** yyyy-mm-dd for a moment in the salon's timezone. */
export const isoDate = (d: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(d);

export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const date = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        timeZone: value.length === 10 ? "UTC" : TIMEZONE,
      }).format(new Date(value))
    : "—";

export const time = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TIMEZONE }).format(new Date(value));

export const time24 = (value: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TIMEZONE }).format(new Date(value));

/** Removes characters that have a meaning inside a PostgREST filter. */
export const safeSearch = (q: string | undefined) => (q ?? "").replace(/[,()*%\\"']/g, " ").trim().slice(0, 60);

/** Same rule as normalize_phone() in the database. */
export const normalizePhone = (value: string) => {
  const d = value.replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
};
