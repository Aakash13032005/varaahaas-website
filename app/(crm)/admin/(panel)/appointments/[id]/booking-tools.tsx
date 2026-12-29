"use client";
import { useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { ActionForm } from "@/components/crm/action-form";
import { browserDb } from "@/lib/crm/supabase/browser";
import { isoDate, time } from "@/lib/crm/format";
import { acceptedMessage, buildCustomerStatusUrl, buildWhatsAppUrl, rejectedMessage, suggestedSlotMessage } from "@/lib/whatsappLink";
import { suggestSlot } from "../actions";

export type Booking = {
  id: string; name: string; phone: string; service: string; status: string; public_token: string | null;
  appointment_date: string; appointment_time: string; suggested_date: string | null; suggested_time: string | null;
};

/** WhatsApp messages and the customer's status link, as the website has always sent them. */
export function WhatsAppTools({ booking }: { booking: Booking }) {
  const [copied, setCopied] = useState(false);
  const message = booking.status === "New Slot Suggested" ? suggestedSlotMessage
    : booking.status === "Rejected" ? rejectedMessage
    : ["Accepted", "Checked In"].includes(booking.status) ? acceptedMessage : null;

  return (
    <div className="flex flex-wrap gap-2">
      {message && (
        <button type="button" className="btn btn-sm border-green-600 text-green-700"
          onClick={() => window.open(buildWhatsAppUrl(booking.phone, message(booking)), "_blank", "noopener,noreferrer")}>
          <MessageCircle size={15} /> {booking.status === "New Slot Suggested" ? "Send new slot on WhatsApp" : booking.status === "Rejected" ? "WhatsApp customer" : "WhatsApp confirmation"}
        </button>
      )}
      {booking.public_token && (
        <button type="button" className="btn btn-sm" onClick={async () => {
          await navigator.clipboard.writeText(buildCustomerStatusUrl(booking.public_token));
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}>
          <Copy size={14} /> {copied ? "Link copied" : "Copy customer status link"}
        </button>
      )}
    </div>
  );
}

export function SuggestSlot({ id }: { id: string }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [date, setDate] = useState("");

  async function pick(value: string) {
    setDate(value);
    setSlots(null);
    if (!value) return setSlots([]);
    const { data } = await browserDb().rpc("get_available_slots", { p_date: value });
    setSlots(((data ?? []) as { slot_time: string }[]).map((r) => r.slot_time));
  }

  return (
    <ActionForm action={suggestSlot.bind(null, id)} submit="Suggest new slot" className="flex flex-wrap items-end gap-2" buttonClass="btn">
      <label><span className="label">New date</span><input type="date" name="date" min={isoDate()} className="input" onChange={(e) => pick(e.target.value)} required /></label>
      <label>
        <span className="label">Available time</span>
        <select name="time" className="input min-w-40" disabled={!slots?.length} required>
          <option value="">{date && slots === null ? "Checking…" : date && !slots?.length ? "No free times" : "Select time"}</option>
          {slots?.map((s) => <option key={s} value={s.slice(0, 5)}>{time(`${date}T${s}+05:30`)}</option>)}
        </select>
      </label>
    </ActionForm>
  );
}
