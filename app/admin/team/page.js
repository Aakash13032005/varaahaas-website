"use client";

import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { UserPlus, ShieldCheck, Users, Loader2, Trash2, ArrowLeft } from "lucide-react";

export default function AdminTeamPage() {
  const router = useRouter();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("staff");
  const [saving, setSaving] = useState(false);
  const [me, setMe] = useState(null);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData?.session;

    if (!session) {
      router.replace("/admin/login");
      return;
    }

    const { data: mine, error: mineError } = await supabase
      .from("admin_members")
      .select("user_id,email,role,active")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (mineError || !mine || !mine.active) {
      await supabase.auth.signOut();
      router.replace("/admin/login?error=not-approved");
      return;
    }

    setMe(mine);

    if (mine.role !== "owner") {
      router.replace("/admin");
      return;
    }

    const { data, error: teamError } = await supabase
      .from("admin_members")
      .select("user_id,email,role,active,created_at")
      .order("created_at", { ascending: true });

    if (teamError) {
      setError(teamError.message);
    } else {
      setMembers(data || []);
    }

    setLoading(false);
  }, [router]);

  useEffect(() => { loadTeam(); }, [loadTeam]);

  async function logAdminAction(action, targetType, targetId, details = {}) {
    const { error } = await supabase.rpc("log_admin_action", {
      p_action: action,
      p_target_type: targetType || null,
      p_target_id: targetId ? String(targetId) : null,
      p_details: details
    });

    if (error) console.warn("Audit log failed:", error.message);
  }

  async function addAdmin(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const { error: rpcError } = await supabase.rpc("owner_add_admin", {
      p_email: email.trim(),
      p_role: role
    });

    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    await logAdminAction(
      "admin_approved",
      "admin_member",
      email.trim(),
      { role }
    );

    setEmail("");
    setRole("staff");
    setMessage("Admin approved successfully.");
    await loadTeam();
  }

  async function changeRole(userId, nextRole) {
    setError("");
    const { error: rpcError } = await supabase.rpc("owner_change_admin_role", {
      p_user_id: userId,
      p_role: nextRole
    });
    if (rpcError) return setError(rpcError.message);

    await logAdminAction(
      "admin_role_changed",
      "admin_member",
      userId,
      { role: nextRole }
    );

    await loadTeam();
  }

  async function toggleActive(member) {
    setError("");
    const { error: rpcError } = await supabase.rpc("owner_set_admin_active", {
      p_user_id: member.user_id,
      p_active: !member.active
    });
    if (rpcError) return setError(rpcError.message);

    await logAdminAction(
      member.active ? "admin_disabled" : "admin_enabled",
      "admin_member",
      member.user_id,
      { email: member.email, active: !member.active }
    );

    await loadTeam();
  }

  async function removeAdmin(member) {
    if (!confirm(`Remove admin access for ${member.email}?`)) return;
    setError("");
    const { error: rpcError } = await supabase.rpc("owner_remove_admin", {
      p_user_id: member.user_id
    });
    if (rpcError) return setError(rpcError.message);

    await logAdminAction(
      "admin_removed",
      "admin_member",
      member.user_id,
      { email: member.email }
    );

    await loadTeam();
  }

  return (
    <>
      <Header />
      <main className="page-main dark-site">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">OWNER CONTROLS</div>
            <h1>Admin Team</h1>
            <p>Approve staff accounts and control who can manage Varaahaas bookings.</p>
          </div>
        </section>

        <section className="section admin-dark-section">
          <div className="container team-page-shell">
            <button className="team-back-link" onClick={() => router.push("/admin")}>
              <ArrowLeft size={16} /> Back to Dashboard
            </button>

            <div className="team-security-note">
              <ShieldCheck />
              <div>
                <strong>Two-step admin setup</strong>
                <span>First create the person's login in Supabase Authentication → Users. Then approve the same email here.</span>
              </div>
            </div>

            {error && <div className="error-message"><strong>Could not update team</strong><span>{error}</span></div>}
            {message && <div className="customer-action-message"><ShieldCheck /><span>{message}</span></div>}

            <div className="team-grid-layout">
              <form className="team-add-card glow-card" onSubmit={addAdmin}>
                <div className="team-card-icon"><UserPlus /></div>
                <h2>Add another admin</h2>
                <p>The email must already exist under Supabase Authentication → Users.</p>

                <div className="field">
                  <label>Admin Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@example.com" required />
                </div>

                <div className="field">
                  <label>Role</label>
                  <select value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="staff">Staff — manage bookings</option>
                    <option value="owner">Owner — bookings + team management</option>
                  </select>
                </div>

                <button className="btn btn-primary btn-full btn-neon" type="submit" disabled={saving}>
                  {saving ? <><Loader2 className="spin" size={17}/> Approving...</> : <><UserPlus size={17}/> Approve Admin</>}
                </button>
              </form>

              <div className="team-list-card glow-card">
                <div className="team-list-heading">
                  <div><Users/><div><strong>Approved admins</strong><span>{members.length} account{members.length === 1 ? "" : "s"}</span></div></div>
                </div>

                {loading ? (
                  <div className="loading-state"><Loader2 className="spin"/><span>Loading team...</span></div>
                ) : (
                  <div className="team-member-list">
                    {members.map((member) => (
                      <div className={`team-member ${!member.active ? "inactive" : ""}`} key={member.user_id}>
                        <div className="team-member-main">
                          <div className="team-avatar">{member.email?.[0]?.toUpperCase() || "A"}</div>
                          <div><strong>{member.email}</strong><span>{member.user_id === me?.user_id ? "This is you" : member.active ? "Active" : "Access disabled"}</span></div>
                        </div>

                        <div className="team-member-actions">
                          <select value={member.role} onChange={(e) => changeRole(member.user_id, e.target.value)} disabled={member.user_id === me?.user_id && member.role === "owner"}>
                            <option value="staff">Staff</option>
                            <option value="owner">Owner</option>
                          </select>

                          {member.user_id !== me?.user_id && (
                            <>
                              <button className={`team-active-btn ${member.active ? "disable" : "enable"}`} onClick={() => toggleActive(member)}>
                                {member.active ? "Disable" : "Enable"}
                              </button>
                              <button className="team-remove-btn" onClick={() => removeAdmin(member)} aria-label="Remove admin"><Trash2 size={15}/></button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
