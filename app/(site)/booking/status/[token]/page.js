"use client";

import Header from "../../../../../components/Header";
import Footer from "../../../../../components/Footer";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Clock3,
  CheckCircle2,
  XCircle,
  Hourglass,
  RefreshCw,
  Loader2,
  Sparkles,
  MessageCircle
} from "lucide-react";
import { supabase } from "../../../../../lib/supabaseClient";
import { formatSlot } from "../../../../../lib/bookingConfig";
import { buildWhatsAppUrl, customerResponseMessage } from "../../../../../lib/whatsappLink";

function StatusIcon({ status }) {
  if (["Accepted", "Checked In", "In Progress", "Completed"].includes(status)) return <CheckCircle2 />;
  if (["Rejected", "Cancelled", "No Show"].includes(status)) return <XCircle />;
  if (status === "New Slot Suggested") return <Sparkles />;
  return <Hourglass />;
}

export default function BookingStatusPage() {
  const params = useParams();
  const token = params?.token;

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [adminWhatsappUrl, setAdminWhatsappUrl] = useState("");

  const loadBooking = useCallback(async () => {
    if (!token) return;

    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase.rpc("get_booking_status", {
      p_token: token
    });

    setLoading(false);

    if (error) {
      console.error(error);
      setErrorMessage(error.message || "Could not load this booking.");
      return;
    }

    if (!data) {
      setErrorMessage("This booking link is invalid or no longer available.");
      setBooking(null);
      return;
    }

    setBooking(data);
  }, [token]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  async function respond(action) {
    setResponding(action);
    setMessage("");
    setErrorMessage("");

    const { data, error } = await supabase.rpc("respond_to_suggested_slot", {
      p_token: token,
      p_action: action
    });

    setResponding("");

    if (error) {
      console.error(error);
      setErrorMessage(error.message || "Could not update your booking.");
      return;
    }

    setMessage(data?.message || "Your response has been saved.");
    await loadBooking();
    const { data: refreshed } = await supabase.rpc("get_booking_status", { p_token: token });
    if (refreshed) {
      const adminNumber = process.env.NEXT_PUBLIC_ADMIN_WHATSAPP_NUMBER || "";
      setAdminWhatsappUrl(buildWhatsAppUrl(adminNumber, customerResponseMessage({ booking: refreshed, action })));
    }
  }

  return (
    <>
      <Header />

      <main className="page-main dark-site">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">YOUR APPOINTMENT</div>
            <h1>Booking status</h1>
            <p>
              This is your private Varaahaas booking page. Keep this link safe.
            </p>
          </div>
        </section>

        <section className="section booking-status-section">
          <div className="container status-page-shell">
            {loading ? (
              <div className="status-loading-card">
                <Loader2 className="spin" />
                <span>Checking your appointment...</span>
              </div>
            ) : errorMessage && !booking ? (
              <div className="status-error-card">
                <XCircle />
                <h2>Booking not found</h2>
                <p>{errorMessage}</p>
              </div>
            ) : booking ? (
              <div className="customer-booking-card glow-card">
                <div className={`customer-status-badge status-${booking.status.toLowerCase().replaceAll(" ", "-")}`}>
                  <StatusIcon status={booking.status} />
                  <div>
                    <span>Current Status</span>
                    <strong>{booking.status}</strong>
                  </div>
                </div>

                <div className="customer-booking-heading">
                  <span>Appointment for</span>
                  <h2>{booking.name}</h2>
                  <p>{booking.service}</p>
                </div>

                <div className="customer-appointment-grid">
                  <div>
                    <CalendarDays />
                    <span>Requested Date</span>
                    <strong>{booking.appointment_date}</strong>
                  </div>
                  <div>
                    <Clock3 />
                    <span>Requested Time</span>
                    <strong>{formatSlot(booking.appointment_time)}</strong>
                  </div>
                </div>

                {booking.status === "Pending" && (
                  <div className="status-explainer pending-explainer">
                    <Hourglass />
                    <div>
                      <strong>Your request is waiting for confirmation.</strong>
                      <span>
                        Varaahaas will accept it, reject it, or suggest another available time.
                      </span>
                    </div>
                  </div>
                )}

                {["Accepted", "Checked In", "In Progress"].includes(booking.status) && (
                  <div className="status-explainer accepted-explainer">
                    <CheckCircle2 />
                    <div>
                      <strong>Your appointment is confirmed.</strong>
                      <span>We look forward to seeing you at Varaahaas.</span>
                    </div>
                  </div>
                )}

                {booking.status === "Completed" && (
                  <div className="status-explainer accepted-explainer">
                    <CheckCircle2 />
                    <div>
                      <strong>This visit is complete.</strong>
                      <span>Thank you for visiting Varaahaas.</span>
                    </div>
                  </div>
                )}

                {["Cancelled", "No Show"].includes(booking.status) && (
                  <div className="status-explainer rejected-explainer">
                    <XCircle />
                    <div>
                      <strong>This appointment is no longer active.</strong>
                      <span>You can return to the Booking page and choose another available slot.</span>
                    </div>
                  </div>
                )}

                {booking.status === "Rejected" && (
                  <div className="status-explainer rejected-explainer">
                    <XCircle />
                    <div>
                      <strong>This booking request was not accepted.</strong>
                      <span>
                        You can return to the Booking page and choose another available slot.
                      </span>
                    </div>
                  </div>
                )}

                {booking.status === "New Slot Suggested" &&
                  booking.suggested_date &&
                  booking.suggested_time && (
                    <div className="suggested-customer-card">
                      <div className="suggested-customer-title">
                        <Sparkles />
                        <div>
                          <span>Varaahaas suggested a new time</span>
                          <strong>Does this appointment work for you?</strong>
                        </div>
                      </div>

                      <div className="suggested-customer-time">
                        <div>
                          <CalendarDays />
                          <span>Date</span>
                          <strong>{booking.suggested_date}</strong>
                        </div>
                        <div>
                          <Clock3 />
                          <span>Time</span>
                          <strong>{formatSlot(booking.suggested_time)}</strong>
                        </div>
                      </div>

                      <div className="customer-response-actions">
                        <button
                          className="btn customer-accept-btn"
                          disabled={!!responding}
                          onClick={() => respond("accept")}
                        >
                          {responding === "accept" ? (
                            <><Loader2 className="spin" size={17} /> Confirming...</>
                          ) : (
                            <><CheckCircle2 size={17} /> Accept New Slot</>
                          )}
                        </button>

                        <button
                          className="btn customer-decline-btn"
                          disabled={!!responding}
                          onClick={() => respond("decline")}
                        >
                          {responding === "decline" ? (
                            <><Loader2 className="spin" size={17} /> Sending...</>
                          ) : (
                            <><XCircle size={17} /> Decline</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                {message && (
                  <div className="customer-action-message step6-response-message">
                    <div><CheckCircle2 /><span>{message}</span></div>
                    {adminWhatsappUrl && (
                      <a href={adminWhatsappUrl} target="_blank" rel="noreferrer" className="btn whatsapp-btn">
                        <MessageCircle size={16} /> Notify Varaahaas on WhatsApp
                      </a>
                    )}
                  </div>
                )}

                {errorMessage && (
                  <div className="error-message">
                    <strong>Could not update booking</strong>
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="customer-status-footer">
                  <button className="btn btn-secondary" onClick={loadBooking}>
                    <RefreshCw size={15} /> Refresh Status
                  </button>
                  <a href="/booking" className="customer-new-booking-link">
                    Make another booking
                  </a>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
