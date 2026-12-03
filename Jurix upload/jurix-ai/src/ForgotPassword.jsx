import React, { useState, useEffect } from "react";
import "./style.css";

const API_URL = "/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const tick = () =>
      setRemaining(
        Math.max(
          0,
          Math.ceil((sentAt + 90000 - Date.now()) / 1000)
        )
      );

    tick();

    const timer = setInterval(tick, 1000);

    return () => clearInterval(timer);
  }, [sentAt]);

  // Format countdown into minutes and seconds
  function formatCountdown(seconds) {
    if (seconds >= 60) {
      const minutes = Math.floor(seconds / 60);
      const remainder = seconds % 60;

      return remainder === 0
        ? `${minutes}m`
        : `${minutes}m ${remainder}s`;
    }

    return `${seconds}s`;
  }

  async function post(path, body) {
    const response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Please check your details."
      );
    }

    return data;
  }

  async function sendCode(e) {
    e.preventDefault();

    if (loading || remaining) return;

    setLoading(true);
    setError("");

    try {
      const normalized = email.trim().toLowerCase();

      const data = await post("/forgot-password", {
        email: normalized,
      });

      if (!data.recovery_token) {
        throw new Error("Unable to start recovery.");
      }

      setEmail(normalized);
      setToken(data.recovery_token);
      setCode("");
      setSentAt(Date.now());

    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Unable to connect to the server."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e) {
    e.preventDefault();

    if (loading || code.length !== 6) return;

    setLoading(true);
    setError("");

    try {
      const data = await post("/verify-reset-code", {
        email,
        code,
        recovery_token: token,
      });

      if (!data.verified || !data.reset_token) {
        throw new Error("Unable to verify code.");
      }

      sessionStorage.setItem("resetEmail", email);
      sessionStorage.setItem("resetToken", data.reset_token);

      window.location.assign("/reset-password");

    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Unable to connect to the server."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="signup-page">
      <header className="signup-header">
        <a href="/" className="logo">
          <span className="logo-icon">⚖</span> Jurix AI
        </a>

        <a href="/login" className="signup-back">
          ← Back to login
        </a>
      </header>

      <main className="signup-main">
        <div className="signup-card">
          <div className="signup-icon">⚖</div>

          <h1>
            {token
              ? "Verify recovery code"
              : "Forgot password?"}
          </h1>

          <p className="signup-subtitle">
            {token
              ? `If an account exists for ${email}, a six-digit recovery code will be sent. Check your inbox and spam folder.`
              : "Enter your email address to recover your account."}
          </p>

          <form onSubmit={token ? verifyCode : sendCode}>
            {token ? (
              <>
                <label htmlFor="recoveryCode">
                  Verification code
                </label>

                <input
                  id="recoveryCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={code}
                  onChange={(e) =>
                    setCode(
                      e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 6)
                    )
                  }
                  disabled={loading}
                  required
                />
              </>
            ) : (
              <>
                <label htmlFor="recoveryEmail">
                  Email address
                </label>

                <input
                  id="recoveryEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </>
            )}

            {error && (
              <p className="password-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="signup-submit"
              disabled={
                loading ||
                (token
                  ? code.length !== 6
                  : !email.trim())
              }
            >
              {loading
                ? "Please wait..."
                : token
                ? "Verify Code →"
                : "Send Recovery Code →"}
            </button>

            {token && (
              <p className="signup-login">
                <button
                  type="button"
                  className="recovery-link"
                  disabled={loading || remaining > 0}
                  onClick={sendCode}
                >
                  {remaining > 0
                    ? `Resend code in ${formatCountdown(remaining)}`
                    : "Resend code"}
                </button>
              </p>
            )}
          </form>

          <p className="signup-login">
            <a href="/login">Return to login</a>
          </p>
        </div>
      </main>

      <footer className="signup-footer">
        © {new Date().getFullYear()} Jurix AI.
        All rights reserved.
      </footer>
    </div>
  );
}