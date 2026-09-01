"use client";

import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, CheckCircle2 } from "lucide-react";
import { supabase } from "../../../lib/supabaseClient";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    async function checkRecoverySession() {
      const { data } = await supabase.auth.getSession();

      if (data?.session) {
        setReady(true);
      } else {
        setErrorMessage(
          "This reset link is invalid or expired. Request a new password reset email."
        );
      }
    }

    checkRecoverySession();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) {
        setReady(true);
        setErrorMessage("");
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");

    if (password.length < 8) {
      setErrorMessage("Use at least 8 characters for your new password.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("The two passwords do not match.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password
    });

    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccess(true);

    setTimeout(async () => {
      await supabase.auth.signOut();
      router.replace("/admin/login");
    }, 1800);
  }

  return (
    <>
      <Header />
      <main className="page-main dark-site">
        <section className="page-hero compact-hero">
          <div className="container">
            <div className="section-kicker">ADMIN SECURITY</div>
            <h1>Create a new password</h1>
            <p>Choose a strong password for your Varaahaas admin account.</p>
          </div>
        </section>

        <section className="section">
          <div className="container login-shell">
            <div className="login-card glow-card">
              <div className="login-icon">
                <KeyRound />
              </div>

              {success ? (
                <div className="reset-success">
                  <CheckCircle2 />
                  <h2>Password updated</h2>
                  <p>Redirecting you back to the admin login page.</p>
                </div>
              ) : (
                <>
                  <h2>New password</h2>
                  <p>Use at least 8 characters and keep it private.</p>

                  {errorMessage && (
                    <div className="error-message">
                      <strong>Password not changed</strong>
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <form className="booking-form" onSubmit={handleSubmit}>
                    <div className="field">
                      <label>New Password</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={!ready}
                      />
                    </div>

                    <div className="field">
                      <label>Confirm New Password</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        disabled={!ready}
                      />
                    </div>

                    <button
                      className="btn btn-primary btn-full"
                      type="submit"
                      disabled={!ready || loading}
                    >
                      {loading ? (
                        <>
                          <Loader2 size={18} className="spin" /> Updating...
                        </>
                      ) : (
                        "Update Password"
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
