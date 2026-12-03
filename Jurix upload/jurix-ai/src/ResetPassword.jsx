import React, { useState, useEffect } from "react";
import "./style.css";

const API_URL = "/api";

export default function ResetPassword() {
  const [email] = useState(() => sessionStorage.getItem("resetEmail"));
  const [token] = useState(() => sessionStorage.getItem("resetToken"));
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const valid = password.length >= 8 && password.length <= 128 && password === confirm;

  useEffect(() => {
    if (!email || !token) window.location.replace("/forgot-password");
  }, [email, token]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!valid || loading || success || !token) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, reset_token: token, password }),
      });
      const data = await response.json();
      if (!response.ok || !data.reset) throw new Error(typeof data.detail === "string" ? data.detail : "Unable to reset password.");
      sessionStorage.removeItem("resetEmail");
      sessionStorage.removeItem("resetToken");
      setPassword("");
      setConfirm("");
      setSuccess(true);
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Unable to connect to the server." : err.message);
    } finally { setLoading(false); }
  }

  if (!email || !token) return null;
  return (
    <div className="signup-page">
      <header className="signup-header">
        <a href="/" className="logo"><span className="logo-icon">⚖</span> Jurix AI</a>
        <a href="/login" className="signup-back">← Back to login</a>
      </header>
      <main className="signup-main">
        <div className="signup-card">
          <div className="signup-icon">⚖</div>
          {success ? <div className="verification-success">
            <h2>✓ Password Reset!</h2>
            <p>Your password has been updated. Please log in with your new password.</p>
            <a href="/login" className="signup-submit">Continue to Login →</a>
          </div> : <>
            <h1>Create new password</h1>
            <p className="signup-subtitle">Choose a password with at least eight characters.</p>
            <form onSubmit={handleSubmit}>
              <label htmlFor="newPassword">New password</label>
              <div className="password-field">
                <input id="newPassword" type={show ? "text" : "password"} autoComplete="new-password" placeholder="Enter new password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={128} disabled={loading} required />
                <button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
              </div>
              <label htmlFor="confirmPassword">Confirm password</label>
              <input id="confirmPassword" type={show ? "text" : "password"} autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={e => setConfirm(e.target.value)} maxLength={128} disabled={loading} required />
              {confirm && <p className={password === confirm ? "password-success" : "password-error"}>{password === confirm ? "Passwords match" : "Passwords do not match"}</p>}
              {error && <p className="password-error" role="alert">{error}</p>}
              <button type="submit" className="signup-submit" disabled={!valid || loading}>{loading ? "Resetting password..." : "Reset Password →"}</button>
            </form>
          </>}
        </div>
      </main>
      <footer className="signup-footer">© {new Date().getFullYear()} Jurix AI. All rights reserved.</footer>
    </div>
  );
}
