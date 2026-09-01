"use client";

import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { History, Loader2, ArrowLeft, RefreshCw } from "lucide-react";

export default function AuditPage() {
  const router = useRouter();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData?.session;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    const { data: member } = await supabase
      .from("admin_members")
      .select("role,active")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (!member?.active || member.role !== "owner") {
      router.replace("/admin");
      return;
    }

    const { data, error } = await supabase
      .from("admin_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(250);

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setLogs(data || []);
  }, [router]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  function formatDate(value) {
    return new Date(value).toLocaleString();
  }

  return (
    <>
      <Header />
      <main className="page-main dark-site">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">OWNER CONTROLS</div>
            <h1>Admin Audit Log</h1>
            <p>See who changed bookings, availability, and team access.</p>
          </div>
        </section>

        <section className="section admin-dark-section">
          <div className="container audit-shell">
            <div className="audit-toolbar">
              <button className="team-back-link" onClick={() => router.push("/admin")}>
                <ArrowLeft size={16} /> Back to Dashboard
              </button>

              <button className="btn btn-secondary" onClick={loadLogs}>
                <RefreshCw size={15} /> Refresh
              </button>
            </div>

            {errorMessage && (
              <div className="error-message">
                <strong>Could not load audit history</strong>
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="audit-card glow-card">
              <div className="audit-heading">
                <History />
                <div>
                  <strong>Recent admin activity</strong>
                  <span>Newest actions first</span>
                </div>
              </div>

              {loading ? (
                <div className="loading-state">
                  <Loader2 className="spin" />
                  <span>Loading activity...</span>
                </div>
              ) : logs.length === 0 ? (
                <div className="empty-audit">No admin actions logged yet.</div>
              ) : (
                <div className="audit-list">
                  {logs.map((log) => (
                    <div className="audit-row" key={log.id}>
                      <div className="audit-dot" />
                      <div className="audit-main">
                        <strong>{log.action}</strong>
                        <span>{log.actor_email || "Unknown admin"}</span>
                      </div>
                      <div className="audit-target">
                        <span>{log.target_type || "system"}</span>
                        <strong>{log.target_id || "—"}</strong>
                      </div>
                      <div className="audit-time">
                        {formatDate(log.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
