"use client";

import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import { useState } from "react";
import { Mail, Loader2, ArrowLeft, CheckCircle2 } from "lucide-react";
import { supabase } from "../../../lib/supabaseClient";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    const redirectTo =
      typeof window !== "undefined"
        ? `${window.location.origin}/admin/reset-password`
        : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo
    });

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSent(true);
  }

  return (
    <>
      <Header />
      <main className="page-main dark-site">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">ADMIN SECURITY</div>
            <h1>Reset your password</h1>
            <p>We’ll send a secure recovery link to your admin email.</p>
          </div>
        </section>

        <section className="section">
          <div className="container login-shell">
            <div className="login-card glow-card">
              <div className="login-icon">
                <Mail />
              </div>

              {!sent ? (
                <>
                  <h2>Forgot password?</h2>
                  <p>Enter the email used for your Varaahaas admin login.</p>

                  {errorMessage && (
                    <div className="error-message">
                      <strong>Could not send reset email</strong>
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <form className="booking-form" onSubmit={handleSubmit}>
                    <div className="field">
                      <label>Admin Email</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@example.com"
                        required
                      />
                    </div>

                    <button
                      className="btn btn-primary btn-full"
                      type="submit"
                      disabled={loading}
                    >
                      {loading ? (
                        <>
                          <Loader2 size={18} className="spin" /> Sending...
                        </>
                      ) : (
                        "Send Reset Link"
                      )}
                    </button>
                  </form>
                </>
              ) : (
                <div className="reset-success">
                  <CheckCircle2 />
                  <h2>Check your email</h2>
                  <p>
                    If that account exists, Supabase has sent a password recovery
                    link. Open it on this device and choose a new password.
                  </p>
                </div>
              )}

              <Link href="/admin/login" className="back-login-link">
                <ArrowLeft size={15} /> Back to Admin Login
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
