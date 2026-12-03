
import React, { useEffect, useState } from "react";
import "./style.css";

const API_URL = "/api";
const RESEND_WAIT = 90;

export default function VerifyEmail() {
  const [email] = useState(
    () => sessionStorage.getItem("signupEmail")
  );

  const [registrationToken] = useState(
    () => sessionStorage.getItem("registrationToken")
  );

  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [resending, setResending] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(() => {
    const savedTime = Number(
      sessionStorage.getItem("verificationSentAt")
    );

    if (!savedTime) return RESEND_WAIT;

    return Math.max(
      0,
      RESEND_WAIT - Math.floor((Date.now() - savedTime) / 1000)
    );
  });

  // Check for a valid pending registration
  useEffect(() => {
    if (!email || !registrationToken) {
      window.location.replace("/signup");
      return;
    }

    if (!sessionStorage.getItem("verificationSentAt")) {
      sessionStorage.setItem(
        "verificationSentAt",
        String(Date.now())
      );
    }
  }, [email, registrationToken]);

  // Resend countdown timer
  useEffect(() => {
    if (verified || !email || !registrationToken) return;

    const timer = setInterval(() => {
      const sentAt = Number(
        sessionStorage.getItem("verificationSentAt")
      );

      if (!sentAt) return;

      const remaining = Math.max(
        0,
        RESEND_WAIT - Math.floor((Date.now() - sentAt) / 1000)
      );

      setSecondsLeft(remaining);
    }, 1000);

    return () => clearInterval(timer);
  }, [verified, email, registrationToken]);

  const formattedTime = `${Math.floor(secondsLeft / 60)}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;

  // Verify email and create account
  async function handleVerify(e) {
    e.preventDefault();

    if (
      code.length !== 6 ||
      loading ||
      resending ||
      verified ||
      !email ||
      !registrationToken
    ) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/verify-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          code,
          registration_token: registrationToken,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Verification failed."
        );
      }

      if (data.verified !== true) {
        throw new Error(
          "Unable to confirm account creation."
        );
      }

      setVerified(true);
      setCode("");

      setMessage(
        "Your account has been created successfully!"
      );

      // Clear temporary registration information
      sessionStorage.removeItem("verificationSentAt");
      sessionStorage.removeItem("registrationToken");
      sessionStorage.removeItem("signupEmail");

    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Unable to connect to the server. Please try again."
          : err.message || "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  // Request a new verification code
  async function handleResend() {
    if (
      secondsLeft > 0 ||
      resending ||
      loading ||
      verified ||
      !email ||
      !registrationToken
    ) return;

    setResending(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/send-verification`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            registration_token: registrationToken,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to resend code."
        );
      }

      sessionStorage.setItem(
        "verificationSentAt",
        String(Date.now())
      );

      setSecondsLeft(RESEND_WAIT);
      setCode("");
      setMessage("A new verification code has been sent!");

    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Unable to connect to the server. Please try again."
          : err.message || "Unable to resend code."
      );
    } finally {
      setResending(false);
    }
  }

  if (!email || !registrationToken) {
    return null;
  }

  return (
    <div className="signup-page">
      <header className="signup-header">
        <a href="/" className="logo">
          <span className="logo-icon">⚖</span> Jurix AI
        </a>

        <a href="/" className="signup-back">
          ← Back to home
        </a>
      </header>

      <main className="signup-main">
        <div className="signup-card verify-card">
          <div className="signup-icon">✉</div>

          <h1>Verify your email</h1>

          <p className="signup-subtitle">
            Enter the 6 digit verification code sent to
            <br />
            <strong>{email}</strong>
          </p>

          {verified ? (
            <div className="verification-success">
              <h2>✓ Email Verified!</h2>

              <p>
                Your email has been verified and your
                account has been created successfully.
              </p>

              <a href="/login" className="signup-submit">
                Continue to Login →
              </a>
            </div>
          ) : (
            <>
              <form onSubmit={handleVerify}>
                <label htmlFor="verificationCode">
                  Verification code
                </label>

                <input
                  id="verificationCode"
                  className="verification-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  disabled={loading || resending}
                  onChange={(e) => {
                    setCode(
                      e.target.value.replace(/\D/g, "").slice(0, 6)
                    );
                    setError("");
                  }}
                  required
                />

                {error && (
                  <p className="password-error" role="alert">
                    {error}
                  </p>
                )}

                {message && (
                  <p className="password-success" role="status">
                    {message}
                  </p>
                )}

                <button
                  type="submit"
                  className="signup-submit"
                  disabled={
                    code.length !== 6 ||
                    loading ||
                    resending ||
                    !email ||
                    !registrationToken
                  }
                >
                  {loading
                    ? "Verifying..."
                    : "Verify Email →"}
                </button>
              </form>

              <p className="signup-login">
                Didn't receive a code?{" "}
                {secondsLeft > 0 ? (
                  <span className="resend-timer">
                    Resend in {formattedTime}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="resend-link"
                    onClick={handleResend}
                    disabled={
                      resending ||
                      loading ||
                      !email ||
                      !registrationToken
                    }
                  >
                    {resending ? "Sending..." : "Resend code"}
                  </button>
                )}
              </p>

              <p className="signup-login">
                <a href="/signup">← Change email address</a>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
