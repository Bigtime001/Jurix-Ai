
import React, { useState } from "react";
import "./style.css";

const API_URL = "/api";

export default function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const passwordsMatch =
    password.length > 0 &&
    password === confirmPassword;

  const passwordValid =
    password.length >= 8 &&
    password.length <= 128;

  const canSubmit =
    name.trim() !== "" &&
    name.trim().length <= 100 &&
    email.trim() !== "" &&
    passwordValid &&
    passwordsMatch;

  async function handleSubmit(e) {
    e.preventDefault();

    if (!canSubmit || loading) return;

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/signup`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password: password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to create account."
        );
      }

      if (!data.registration_token || !data.email) {
        throw new Error(
          "Invalid registration response. Please try again."
        );
      }

      // Store temporary registration information
      sessionStorage.setItem(
        "signupEmail",
        data.email
      );

      sessionStorage.setItem(
        "registrationToken",
        data.registration_token
      );

      sessionStorage.setItem(
        "verificationSentAt",
        String(Date.now())
      );

      // Clear password fields
      setPassword("");
      setConfirmPassword("");

      // Redirect to email verification
      window.location.href = "/verify-email";

    } catch (error) {
      setMessage(
        error.message === "Failed to fetch"
          ? "Unable to connect to the server. Please try again."
          : error.message || "Something went wrong."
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

        <a href="/" className="signup-back">
          ← Back to home
        </a>
      </header>

      <main className="signup-main">
        <div className="signup-card">
          <div className="signup-icon">⚖</div>

          <h1>Create your account</h1>

          <p className="signup-subtitle">
            Start your journey to smarter legal research.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="name">Name</label>

            <input
              id="name"
              type="text"
              placeholder="Enter the name you'd like to be addressed by"
              autoComplete="nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              disabled={loading}
              required
            />

            <label htmlFor="email">Email address</label>

            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />

            <label htmlFor="password">Password</label>

            <div className="password-field">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                disabled={loading}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {password.length > 0 && !passwordValid && (
              <p className="password-error">
                Password must contain between 8 and 128 characters.
              </p>
            )}

            <label htmlFor="confirmPassword">
              Confirm password
            </label>

            <input
              id="confirmPassword"
              type={showPassword ? "text" : "password"}
              placeholder="Confirm your password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              maxLength={128}
              disabled={loading}
              aria-invalid={
                confirmPassword.length > 0 && !passwordsMatch
              }
              required
            />

            {confirmPassword.length > 0 && (
              passwordsMatch ? (
                <p className="password-success" role="status">
                  ✓ Passwords match
                </p>
              ) : (
                <p className="password-error" role="alert">
                  ✕ Passwords do not match
                </p>
              )
            )}

            {message && (
              <p className="signup-message" role="alert">
                {message}
              </p>
            )}

            <button
              type="submit"
              className="signup-submit"
              disabled={!canSubmit || loading}
            >
              {loading
                ? "Sending verification code..."
                : "Create Account →"}
            </button>
          </form>

          <p className="signup-login">
            Already have an account?{" "}
            <a href="/login">Log In</a>
          </p>

          <p className="signup-terms">
            By creating an account, you agree to our
            future Terms of Service and Privacy Policy.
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
