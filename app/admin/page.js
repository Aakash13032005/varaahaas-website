"use client";

import Header from "../../components/Header";
import Footer from "../../components/Footer";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { LogOut, RefreshCw, Loader2, CalendarOff, Clock3, Trash2, Copy, MessageCircle } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { formatSlot } from "../../lib/bookingConfig";
import { buildWhatsAppUrl, acceptedMessage, rejectedMessage, suggestedSlotMessage } from "../../lib/whatsappLink";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminPage() {
  const router = useRouter();
  const [bookings, setBookings] = useState([]);
  const [reschedule, setReschedule] = useState({});
  const [rescheduleSlots, setRescheduleSlots] = useState({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminRole, setAdminRole] = useState("");
  const [hours, setHours] = useState([]);
  const [blockedDates, setBlockedDates] = useState([]);
  const [blockDate, setBlockDate] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setMessage("");
    const { data, error } = await supabase.from("bookings").select("*").order("created_at", { ascending: false });
    setLoading(false);
    if (error) {
      console.error(error);
      setMessage("Could not load bookings.");
      return;
    }
    setBookings(data || []);
  }, []);

  const loadAvailability = useCallback(async () => {
    setAvailabilityLoading(true);
    const [hoursResult, blockedResult] = await Promise.all([
      supabase.from("business_hours").select("*").order("day_of_week"),
      supabase.from("blocked_dates").select("*").order("blocked_date")
    ]);
    setAvailabilityLoading(false);

    if (hoursResult.error || blockedResult.error) {
      console.error(hoursResult.error || blockedResult.error);
      setMessage("Availability settings could not load. Run supabase/step4.sql first.");
      return;
    }
    setHours(hoursResult.data || []);
    setBlockedDates(blockedResult.data || []);
  }, []);

  useEffect(() => {
    async function initialise() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace("/admin/login");
        return;
      }
      const { data: member, error: memberError } = await supabase
        .from("admin_members")
        .select("role,active")
        .eq("user_id", data.session.user.id)
        .maybeSingle();

      if (memberError || !member || !member.active) {
        await supabase.auth.signOut();
        router.replace("/admin/login?error=not-approved");
        return;
      }

      setAdminEmail(data.session.user.email || "");
      setAdminRole(member.role);
      await Promise.all([loadBookings(), loadAvailability()]);
    }
    initialise();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    });
    return () => subscription.unsubscribe();
  }, [router, loadBookings, loadAvailability]);

  async function logAdminAction(action, targetType, targetId, details = {}) {
    const { error } = await supabase.rpc("log_admin_action", {
      p_action: action,
      p_target_type: targetType || null,
      p_target_id: targetId ? String(targetId) : null,
      p_details: details
    });

    if (error) {
      console.warn("Audit log failed:", error.message);
    }
  }

  async function updateStatus(id, status) {
    setMessage("");
    const { error } = await supabase.from("bookings").update({
      status,
      suggested_date: null,
      suggested_time: null
    }).eq("id", id);
    if (error) {
      console.error(error);
      setMessage("Could not update this booking.");
      return;
    }
    await logAdminAction(
      status === "Accepted" ? "booking_accepted" : "booking_rejected",
      "booking",
      id,
      { status }
    );

    await loadBookings();
  }

  async function loadRescheduleSlots(id, date) {
    setReschedule((old) => ({ ...old, [id]: { date, time: "" } }));
    setRescheduleSlots((old) => ({ ...old, [id]: { loading: true, slots: [] } }));
    if (!date) return;

    const { data, error } = await supabase.rpc("get_available_slots", { p_date: date });
    if (error) {
      console.error(error);
      setMessage(error.message || "Could not load available reschedule slots.");
      setRescheduleSlots((old) => ({ ...old, [id]: { loading: false, slots: [] } }));
      return;
    }
    setRescheduleSlots((old) => ({ ...old, [id]: { loading: false, slots: (data || []).map(r => r.slot_time) } }));
  }

  async function suggestSlot(id) {
    const values = reschedule[id] || {};
    if (!values.date || !values.time) {
      alert("Please choose an available new date and time.");
      return;
    }

    const { error } = await supabase.rpc("admin_suggest_booking_slot", {
      p_booking_id: id,
      p_date: values.date,
      p_time: values.time
    });

    if (error) {
      console.error(error);
      setMessage(error.message || "Could not suggest the new slot.");
      return;
    }
    await logAdminAction(
      "booking_rescheduled",
      "booking",
      id,
      { suggested_date: values.date, suggested_time: values.time }
    );

    setReschedule((old) => ({ ...old, [id]: { date: "", time: "" } }));
    setRescheduleSlots((old) => ({ ...old, [id]: { loading: false, slots: [] } }));
    await loadBookings();
  }

  async function removeBooking(id) {
    if (!confirm("Delete this booking permanently?")) return;
    const { error } = await supabase.from("bookings").delete().eq("id", id);
    if (error) {
      console.error(error);
      setMessage("Could not delete this booking.");
      return;
    }
    await logAdminAction(
      "booking_deleted",
      "booking",
      id
    );

    await loadBookings();
  }

  async function toggleDay(day) {
    const { error } = await supabase.from("business_hours").update({ is_open: !day.is_open }).eq("day_of_week", day.day_of_week);
    if (error) return setMessage(error.message);

    await logAdminAction(
      day.is_open ? "business_day_closed" : "business_day_opened",
      "business_hours",
      day.day_of_week,
      { day_of_week: day.day_of_week, is_open: !day.is_open }
    );

    await loadAvailability();
  }

  async function saveHours(day, patch) {
    const next = { ...day, ...patch };
    const { error } = await supabase.from("business_hours").update({
      open_time: next.open_time,
      close_time: next.close_time,
      slot_minutes: Number(next.slot_minutes)
    }).eq("day_of_week", day.day_of_week);
    if (error) return setMessage(error.message);

    await logAdminAction(
      "business_hours_updated",
      "business_hours",
      day.day_of_week,
      {
        day_of_week: day.day_of_week,
        open_time: next.open_time,
        close_time: next.close_time,
        slot_minutes: Number(next.slot_minutes)
      }
    );

    await loadAvailability();
  }

  async function addBlockedDate(e) {
    e.preventDefault();
    if (!blockDate) return;
    const { error } = await supabase.from("blocked_dates").insert({ blocked_date: blockDate, reason: blockReason.trim() || null });
    if (error) {
      setMessage(error.code === "23505" ? "That date is already blocked." : error.message);
      return;
    }
    await logAdminAction(
      "date_blocked",
      "blocked_date",
      blockDate,
      { reason: blockReason.trim() || null }
    );

    setBlockDate("");
    setBlockReason("");
    await loadAvailability();
  }

  async function deleteBlockedDate(id) {
    const { error } = await supabase.from("blocked_dates").delete().eq("id", id);
    if (error) return setMessage(error.message);
    await loadAvailability();
  }

  function openCustomerWhatsApp(booking, type) {
    let message = "";
    if (type === "accepted") message = acceptedMessage(booking);
    if (type === "rejected") message = rejectedMessage(booking);
    if (type === "suggested") message = suggestedSlotMessage(booking);
    window.open(buildWhatsAppUrl(booking.phone, message), "_blank", "noopener,noreferrer");
  }

  async function copyCustomerStatusLink(token) {
    if (!token || typeof window === "undefined") return;
    const url = `${window.location.origin}/booking/status/${token}`;
    await navigator.clipboard.writeText(url);
    setMessage("Customer status link copied.");
    setTimeout(() => setMessage(""), 1800);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  function displayTime(time) {
    return time ? formatSlot(time) : "";
  }

  return (
    <>
      <Header />
      <main className="page-main admin-page dark-site">
        <section className="page-hero">
          <div className="container admin-hero-row">
            <div>
              <div className="section-kicker">ADMIN DASHBOARD</div>
              <h1>Bookings & availability</h1>
              <p>Manage appointments, working hours and blocked dates.</p>
            </div>
            <div className="admin-account step9-admin-account">
              <span>{adminEmail} {adminRole ? `• ${adminRole}` : ""}</span>
              {adminRole === "owner" && (
                <>
                  <button className="btn btn-secondary" onClick={() => router.push("/admin/team")}>Manage Team</button>
                  <button className="btn btn-secondary" onClick={() => router.push("/admin/audit")}>Audit Log</button>
                </>
              )}
              <button className="btn btn-secondary" onClick={logout}><LogOut size={16} /> Logout</button>
            </div>
          </div>
        </section>

        <section className="section admin-dark-section">
          <div className="container">
            {message && <div className="error-message admin-message">{message}</div>}

            <div className="availability-panel glow-card">
              <div className="admin-section-title">
                <div><div className="section-kicker">AVAILABILITY</div><h2>Working hours & holidays</h2></div>
                <button className="btn btn-secondary" onClick={loadAvailability}><RefreshCw size={15}/> Refresh</button>
              </div>

              {availabilityLoading ? (
                <div className="loading-state"><Loader2 className="spin"/><span>Loading availability...</span></div>
              ) : (
                <>
                  <div className="hours-grid">
                    {hours.map((day) => (
                      <div className={`hours-row ${!day.is_open ? "closed" : ""}`} key={day.day_of_week}>
                        <div className="day-label"><strong>{DAYS[day.day_of_week]}</strong><button className={`open-toggle ${day.is_open ? "open" : ""}`} onClick={() => toggleDay(day)}>{day.is_open ? "Open" : "Closed"}</button></div>
                        <input type="time" value={String(day.open_time).slice(0,5)} disabled={!day.is_open} onChange={(e) => setHours(old => old.map(x => x.day_of_week === day.day_of_week ? {...x, open_time:e.target.value} : x))} onBlur={(e) => saveHours(day, {open_time:e.target.value})}/>
                        <span className="hours-to">to</span>
                        <input type="time" value={String(day.close_time).slice(0,5)} disabled={!day.is_open} onChange={(e) => setHours(old => old.map(x => x.day_of_week === day.day_of_week ? {...x, close_time:e.target.value} : x))} onBlur={(e) => saveHours(day, {close_time:e.target.value})}/>
                        <select value={day.slot_minutes} disabled={!day.is_open} onChange={(e) => saveHours(day, {slot_minutes:e.target.value})}>
                          <option value="30">30 min slots</option>
                          <option value="45">45 min slots</option>
                          <option value="60">60 min slots</option>
                          <option value="90">90 min slots</option>
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="blocked-dates-section">
                    <div className="blocked-heading"><CalendarOff/><div><strong>Blocked dates / holidays</strong><span>Customers will see no appointment slots on these dates.</span></div></div>
                    <form className="block-date-form" onSubmit={addBlockedDate}>
                      <input type="date" value={blockDate} onChange={(e)=>setBlockDate(e.target.value)} required />
                      <input value={blockReason} onChange={(e)=>setBlockReason(e.target.value)} placeholder="Reason (optional)" />
                      <button className="btn btn-primary" type="submit">Block Date</button>
                    </form>
                    <div className="blocked-list">
                      {blockedDates.length === 0 ? <span className="no-blocked">No blocked dates.</span> : blockedDates.map(item => (
                        <div className="blocked-chip" key={item.id}><div><strong>{item.blocked_date}</strong><span>{item.reason || "Unavailable"}</span></div><button onClick={()=>deleteBlockedDate(item.id)} aria-label="Remove blocked date"><Trash2 size={15}/></button></div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="admin-toolbar bookings-toolbar">
              <div><strong>{bookings.length}</strong><span>Total booking requests</span></div>
              <button className="btn btn-secondary" onClick={loadBookings}><RefreshCw size={16} /> Refresh Bookings</button>
            </div>

            {loading ? (
              <div className="loading-state"><Loader2 className="spin"/><span>Loading bookings...</span></div>
            ) : bookings.length === 0 ? (
              <div className="empty-state glow-card"><h2>No bookings yet</h2><p>Customer bookings will appear here automatically.</p></div>
            ) : (
              <div className="booking-table-wrap">
                {bookings.map((booking) => {
                  const slotState = rescheduleSlots[booking.id] || { loading:false, slots:[] };
                  return (
                    <article className="admin-booking glow-card" key={booking.id}>
                      <div className="admin-booking-top">
                        <div>
                          <span className={`status ${booking.status.toLowerCase().replaceAll(" ", "-")}`}>{booking.status}</span>
                          <h3>{booking.name}</h3>
                          <p>{booking.phone}{booking.email ? ` • ${booking.email}` : ""}</p>
                        </div>
                        <div className="appointment-time"><strong>{booking.appointment_date}</strong><span>{displayTime(booking.appointment_time)}</span></div>
                      </div>

                      <div className="booking-details">
                        <div><span>Service</span><strong>{booking.service}</strong></div>
                        <div><span>Notes</span><strong>{booking.notes || "—"}</strong></div>
                      </div>

                      {booking.suggested_date && (
                        <div className="suggested-box step6-suggested-box">
                          <span>Suggested slot: <strong>{booking.suggested_date} at {displayTime(booking.suggested_time)}</strong></span>
                          <button className="btn whatsapp-btn admin-whatsapp-btn" onClick={() => openCustomerWhatsApp(booking, "suggested")}>
                            <MessageCircle size={16} /> Send New Slot on WhatsApp
                          </button>
                        </div>
                      )}

                      <div className="admin-actions">
                        <button className="btn btn-accept" onClick={()=>updateStatus(booking.id,"Accepted")}>Accept</button>
                        <button className="btn btn-reject" onClick={()=>updateStatus(booking.id,"Rejected")}>Reject</button>
                        {booking.status === "Accepted" && (
                          <button className="btn whatsapp-btn admin-whatsapp-btn" onClick={() => openCustomerWhatsApp(booking, "accepted")}>
                            <MessageCircle size={16} /> WhatsApp Confirmation
                          </button>
                        )}
                        {booking.status === "Rejected" && (
                          <button className="btn whatsapp-btn admin-whatsapp-btn" onClick={() => openCustomerWhatsApp(booking, "rejected")}>
                            <MessageCircle size={16} /> WhatsApp Customer
                          </button>
                        )}

                        <div className="reschedule-inline step4-reschedule">
                          <input type="date" value={reschedule[booking.id]?.date || ""} onChange={(e)=>loadRescheduleSlots(booking.id,e.target.value)} />
                          <select value={reschedule[booking.id]?.time || ""} disabled={!reschedule[booking.id]?.date || slotState.loading} onChange={(e)=>setReschedule({...reschedule,[booking.id]:{...reschedule[booking.id],time:e.target.value}})}>
                            <option value="">{slotState.loading ? "Checking..." : "Available time"}</option>
                            {slotState.slots.map(time => <option key={time} value={time}>{displayTime(time)}</option>)}
                          </select>
                          <button className="btn btn-secondary" onClick={()=>suggestSlot(booking.id)}>Suggest New Slot</button>
                        </div>
                        {booking.public_token && (
                          <button
                            className="status-link-copy"
                            onClick={() => copyCustomerStatusLink(booking.public_token)}
                          >
                            <Copy size={14} /> Copy Customer Status Link
                          </button>
                        )}
                        <button className="delete-link" onClick={()=>removeBooking(booking.id)}>Delete</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
