"use client";

import Header from "../../components/Header";
import Footer from "../../components/Footer";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Clock3, CalendarOff, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { BOOKING_CONFIG, formatSlot } from "../../lib/bookingConfig";
import { buildWhatsAppUrl, newBookingMessage } from "../../lib/whatsappLink";

const serviceOptions = [
  "Makeup & Services",
  "Skin",
  "Hair",
  "Face & Body",
  "Hands & Leg Care",
  "Waxing",
  "Basics & Other Services"
];

function todayForInput() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().split("T")[0];
}

export default function BookingPage() {
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusUrl, setStatusUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const minDate = useMemo(() => todayForInput(), []);

  useEffect(() => {
    async function loadSlots() {
      setSelectedTime("");
      setSlots([]);
      setErrorMessage("");

      if (!selectedDate) return;

      setSlotsLoading(true);
      const { data, error } = await supabase.rpc("get_available_slots", {
        p_date: selectedDate
      });
      setSlotsLoading(false);

      if (error) {
        console.error(error);
        setErrorMessage(
          "Could not load available times. Please make sure the Step 4 SQL has been run in Supabase."
        );
        return;
      }

      setSlots((data || []).map((row) => row.slot_time));
    }

    loadSlots();
  }, [selectedDate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitted(false);
    setErrorMessage("");
    setStatusUrl("");
    setCopied(false);
    setWhatsappUrl("");

    if (!selectedTime) {
      setErrorMessage("Please choose one of the available time slots.");
      return;
    }

    setLoading(true);
    const form = new FormData(e.currentTarget);

    const { data, error } = await supabase.rpc("create_booking_public", {
      p_name: form.get("name")?.trim(),
      p_phone: form.get("phone")?.trim(),
      p_email: form.get("email")?.trim() || null,
      p_service: form.get("service"),
      p_date: selectedDate,
      p_time: selectedTime,
      p_notes: form.get("notes")?.trim() || null
    });

    setLoading(false);

    if (error) {
      console.error(error);
      setErrorMessage(error.message || "Could not send the booking request.");
      // Refresh slots in case another customer took the same time.
      const { data } = await supabase.rpc("get_available_slots", { p_date: selectedDate });
      setSlots((data || []).map((row) => row.slot_time));
      setSelectedTime("");
      return;
    }

    setSubmitted(true);

    const token = data?.public_token;
    if (token && typeof window !== "undefined") {
      const privateStatusUrl = `${window.location.origin}/booking/status/${token}`;
      setStatusUrl(privateStatusUrl);
      const adminNumber = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER || "";
      setWhatsappUrl(buildWhatsAppUrl(adminNumber, newBookingMessage({
        name: form.get("name")?.trim(),
        phone: form.get("phone")?.trim(),
        service: form.get("service"),
        date: selectedDate,
        time: selectedTime,
        token
      })));
    }

    e.currentTarget.reset();
    setSelectedDate("");
    setSelectedTime("");
    setSlots([]);
  }


  async function copyStatusLink() {
    if (!statusUrl) return;
    await navigator.clipboard.writeText(statusUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <Header />
      <main className="page-main dark-site">
        <section className="page-hero">
          <div className="container">
            <div className="section-kicker">BOOK APPOINTMENT</div>
            <h1>Choose an available date & time</h1>
            <p>
              Only free appointment slots are shown. Once a customer requests a
              slot, another customer cannot book the same time.
            </p>
          </div>
        </section>

        <section className="section booking-dark-section">
          <div className="container booking-layout">
            <div className="booking-info glow-card booking-rules-card">
              <h2>Booking hours</h2>
              <div className="booking-rule"><Clock3 /> <span>{BOOKING_CONFIG.defaultOpeningText}</span></div>
              <div className="booking-rule"><CalendarOff /> <span>{BOOKING_CONFIG.closedDayText}</span></div>
              <p className="booking-rule-note">
                The admin can block holidays or unavailable dates from the dashboard.
              </p>

              <h3>How it works</h3>
              <p>1. Choose your service and appointment date.</p>
              <p>2. The website shows only free time slots.</p>
              <p>3. Send your request to reserve that slot.</p>
              <p>4. We accept it or suggest another available time.</p>

              <div className="contact-box">
                <strong>Varaahaas Beauty Salon & Training Institute</strong>
                <span>No.44, Anna Salai, Lakshmi Nagar, Porur, Chennai – 600116</span>
              </div>
            </div>

            <div className="booking-form-card booking-form-dark">
              {submitted && (
                <div className="step5-success-wrap">
                  <div className="success-message">
                    <CheckCircle2 />
                    <div>
                      <strong>Booking request sent!</strong>
                      <span>Your selected slot is now reserved while we review it.</span>
                    </div>
                  </div>

                  {statusUrl && (
                    <div className="customer-status-link-card">
                      <div>
                        <strong>Save your private booking-status link</strong>
                        <span>
                          Use this link to check Pending / Accepted / Rejected,
                          or respond if we suggest a new appointment time.
                        </span>
                      </div>

                      <div className="customer-status-actions">
                        <a
                          href={statusUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary"
                        >
                          <ExternalLink size={16} /> Check Status
                        </a>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={copyStatusLink}
                        >
                          <Copy size={16} /> {copied ? "Copied!" : "Copy Link"}
                        </button>
                        {whatsappUrl && (
                          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="btn whatsapp-btn">
                            <MessageCircle size={17} /> Send Booking on WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="error-message">
                  <strong>Booking not sent</strong>
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="booking-form">
                <div className="field">
                  <label>Your Name</label>
                  <input name="name" required placeholder="Enter your name" />
                </div>

                <div className="field-grid">
                  <div className="field">
                    <label>Phone Number</label>
                    <input name="phone" required placeholder="+91..." />
                  </div>
                  <div className="field">
                    <label>Email</label>
                    <input name="email" type="email" placeholder="Optional" />
                  </div>
                </div>

                <div className="field">
                  <label>Service</label>
                  <select name="service" required defaultValue="">
                    <option value="" disabled>Select a service</option>
                    {serviceOptions.map((service) => <option key={service}>{service}</option>)}
                  </select>
                </div>

                <div className="field">
                  <label>Preferred Date</label>
                  <input
                    name="date"
                    type="date"
                    min={minDate}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label>Available Time</label>
                  {!selectedDate ? (
                    <div className="slot-placeholder">Choose a date first.</div>
                  ) : slotsLoading ? (
                    <div className="slot-placeholder"><Loader2 className="spin" size={17} /> Checking availability...</div>
                  ) : slots.length === 0 ? (
                    <div className="slot-placeholder slot-unavailable">No appointments available on this date.</div>
                  ) : (
                    <div className="slot-grid">
                      {slots.map((time) => (
                        <button
                          key={time}
                          type="button"
                          className={`slot-button ${selectedTime === time ? "selected" : ""}`}
                          onClick={() => setSelectedTime(time)}
                        >
                          {formatSlot(time)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="field">
                  <label>Notes</label>
                  <textarea
                    name="notes"
                    rows="4"
                    placeholder="Tell us the exact service, event, hair length, etc."
                  />
                </div>

                <button
                  className="btn btn-primary btn-full btn-neon"
                  type="submit"
                  disabled={loading || !selectedTime}
                >
                  {loading ? <><Loader2 size={18} className="spin" /> Reserving...</> : "Send Booking Request"}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
