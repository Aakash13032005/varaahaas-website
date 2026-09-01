"use client";

import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LockKeyhole, Loader2 } from "lucide-react";
import { supabase } from "../../../lib/supabaseClient";

export default function AdminLoginPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const { data: member } = await supabase
          .from("admin_members")
          .select("role,active")
          .eq("user_id", data.session.user.id)
          .maybeSingle();

        if (member?.active) {
          router.replace("/admin");
        } else {
          await supabase.auth.signOut();
        }
      }
    }
    checkSession();
  }, [router]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    const form = new FormData(e.currentTarget);
    const email = form.get("email");
    const password = form.get("password");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setLoading(false);

    if (error) {
      setErrorMessage("Incorrect email or password.");
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data: member, error: memberError } = await supabase
      .from("admin_members")
      .select("role,active")
      .eq("user_id", userId)
      .maybeSingle();

    if (memberError || !member || !member.active) {
      await supabase.auth.signOut();
      setErrorMessage("This account is not approved as a Varaahaas admin.");
      return;
    }

    router.replace("/admin");
    router.refresh();
  }

  return (
    <>
      <Header />
      <main className="page-main">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">PRIVATE AREA</div>
            <h1>Admin Login</h1>
            <p>Only Varaahaas staff should sign in here.</p>
          </div>
        </section>

        <section className="section">
          <div className="container login-shell">
            <div className="login-card glow-card">
              <div className="login-icon">
                <LockKeyhole />
              </div>

              <h2>Welcome back</h2>
              <p>Sign in to manage customer appointment requests.</p>

              {errorMessage && (
                <div className="error-message">
                  <strong>Login failed</strong>
                  <span>{errorMessage}</span>
                </div>
              )}

              <form className="booking-form" onSubmit={handleLogin}>
                <div className="field">
                  <label>Admin Email</label>
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="admin@example.com"
                    autoComplete="email"
                  />
                </div>

                <div className="field">
                  <label>Password</label>
                  <input
                    name="password"
                    type="password"
                    required
                    placeholder="Enter password"
                    autoComplete="current-password"
                  />
                </div>

                <div className="login-helper-row">
                  <Link href="/admin/forgot-password">
                    Forgot password?
                  </Link>
                </div>

                <button
                  className="btn btn-primary btn-full"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 size={18} className="spin" /> Signing in...
                    </>
                  ) : (
                    "Login to Dashboard"
                  )}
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
