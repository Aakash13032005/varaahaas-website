export const TIMEZONE = "Asia/Kolkata";

export const PERMISSIONS = {
  customers: "Customer Management",
  "customers.delete": "Deactivate customers",
  appointments: "Appointment Management",
  billing: "Billing & payments",
  "billing.edit": "Edit existing bills",
  enquiries: "Enquiries",
  feedback: "Feedback",
  reports: "Reports & exports",
  inventory: "Inventory",
  expenses: "Expenses",
} as const;
export type Permission = keyof typeof PERMISSIONS;

/** Keys are the values stored in the existing bookings table, so the website keeps working. */
export const APPOINTMENT_STATUS = {
  Pending: "Pending", "New Slot Suggested": "New Slot Suggested", Accepted: "Confirmed", "Checked In": "Checked In",
  "In Progress": "In Progress", Completed: "Completed", Cancelled: "Cancelled", Rejected: "Rejected", "No Show": "No Show",
  "Reschedule Declined": "Reschedule Declined",
};
export type AppointmentStatus = keyof typeof APPOINTMENT_STATUS;
export const ENQUIRY_STATUS = {
  new: "New", pending: "Pending", follow_up: "Follow-up Required", converted: "Converted",
  not_interested: "Not Interested", closed: "Closed",
};
export const PAYMENT_METHODS = { cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank Transfer", other: "Other" };
export const PAYMENT_STATUS = { paid: "Paid", partial: "Partially Paid", pending: "Pending" };
export const INVENTORY_TYPES = {
  purchase: "Stock in (purchase)", usage: "Used in salon", sale: "Sold", adjustment: "Correction (+/-)",
};
export const ENQUIRY_SOURCES = ["Walk-in", "Phone call", "WhatsApp", "Instagram", "Facebook", "Google", "Referral", "Other"];
