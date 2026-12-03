import React, { useState, useEffect } from "react";
import "./style.css";

const API_URL = "/api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  // Check for an existing login session
  useEffect(() => {
    const controller = new AbortController();

    async function checkSession() {
      try {
        const response = await fetch(`${API_URL}/me`, {
          credentials: "include",
          signal: controller.signal,
        });

        if (response.ok) {
          window.location.replace("/dashboard");
          return;
        }
      } catch (error) {
        if (error.name === "AbortError") return;

        console.error("Session check failed:", error);
      }

      if (!controller.signal.aborted) {
        setCheckingSession(false);
      }
    }

    checkSession();

    return () => controller.abort();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();

    if (loading || checkingSession) return;

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to log in."
        );
      }

      // Confirm that the session cookie works
      const sessionResponse = await fetch(`${API_URL}/me`, {
        credentials: "include",
      });

      if (!sessionResponse.ok) {
        throw new Error(
          "Unable to establish login session."
        );
      }

      setPassword("");
      window.location.replace("/dashboard");

    } catch (error) {
      setMessage(
        error.message === "Failed to fetch"
          ? "Unable to connect to the server."
          : error.message || "Something went wrong."
      );

      setLoading(false);
    }
  }

  // Display loading screen while checking session
  if (checkingSession) {
    return (
      <div className="dashboard-loading">
        <span>⚖</span>
        <h2>Jurix AI</h2>
        <p>Loading your workspace...</p>
      </div>
    );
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
        <div className="signup-card">
          <div className="signup-icon">⚖</div>

          <h1>Welcome back</h1>

          <p className="signup-subtitle">
            Log in to continue your legal research journey.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="loginEmail">
              Email address
            </label>

            <input
              id="loginEmail"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />

            <div className="login-password-label">
              <label htmlFor="loginPassword">
                Password
              </label>

              <a href="/forgot-password">
                Forgot password?
              </a>
            </div>

            <div className="password-field">
              <input
                id="loginPassword"
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                maxLength={128}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {message && (
              <p className="password-error" role="alert">
                {message}
              </p>
            )}

            <button
              type="submit"
              className="signup-submit"
              disabled={
                loading ||
                !email.trim() ||
                !password
              }
            >
              {loading ? "Logging in..." : "Log In →"}
            </button>
          </form>

          <p className="signup-login">
            Don't have an account?{" "}
            <a href="/signup">Create Account</a>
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