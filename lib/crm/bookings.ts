import type { AppointmentStatus } from "./constants";

export const BOOKING_COLUMNS = "id, name, phone, service, appointment_date, appointment_time, duration_minutes, status, source, employees(name)";

export type Appt = {
  id: string; starts_at: string; ends_at: string; date: string; status: AppointmentStatus; source: string;
  name: string; phone: string; service: string; employee: string | null;
};

/** A row of the bookings table (salon-local date and time) as a calendar entry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toAppt(row: any): Appt {
  const start = new Date(`${row.appointment_date}T${row.appointment_time}+05:30`);
  const end = new Date(start.getTime() + (row.duration_minutes ?? 30) * 60000);
  return {
    id: row.id, date: row.appointment_date, starts_at: start.toISOString(), ends_at: end.toISOString(),
    status: row.status, source: row.source, name: row.name, phone: row.phone, service: row.service,
    employee: row.employees?.name ?? null,
  };
}
