
import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom/client";
import "./style.css";
import Signup from "./signup.jsx";
import Login from "./login";
import VerifyEmail from "./verifyemail.jsx";
import ForgotPassword from "./ForgotPassword";
import ResetPassword from "./ResetPassword";
import Dashboard from "./Dashboard";
import GuestRoute from "./GuestRoute";

function App() {
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch(
          "/api/me",
          {
            credentials: "include"
          }
        );

        if (response.ok) {
          window.location.replace("/dashboard");
          return;
        }
      } catch (error) {
        console.error("Session check failed:", error);
      }

      setCheckingSession(false);
    }

    checkSession();
  }, []);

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
    <div className="app">
      <header className="navbar">
        <a className="logo" href="/">
          <span className="logo-icon">⚖</span> Jurix AI
        </a>

        <nav className="nav-links">
          <a href="#home">Home</a>
          <a href="#features">Features</a>
          <a href="#jurisdictions">Jurisdictions</a>
        </nav>

        <div className="nav-actions">
          <a href="/login" className="login-link">
            Log In
          </a>
          <a href="/signup" className="btn btn-green">
            Create Account
          </a>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <span className="eyebrow">
              AI-POWERED LEGAL ASSISTANT
            </span>

            <h1>
              Your Intelligent <br />
              <span>Legal Research</span> Partner.
            </h1>

            <p className="hero-description">
              Understand complex legal principles, explore case law,
              and research with confidence. Built for law students,
              researchers, and legal professionals.
            </p>

            <div className="hero-buttons">
              <a
                href="/signup"
                className="btn btn-green btn-large"
              >
                Get Started Free <span>→</span>
              </a>

              <a
                href="#features"
                className="btn btn-outline btn-large"
              >
                Explore Features
              </a>
            </div>

            <div
              className="jurisdiction-info"
              id="jurisdictions"
            >
              <p>LEGAL KNOWLEDGE ACROSS JURISDICTIONS</p>

              <div className="jurisdiction-list">
                <span>🇳🇬 Nigeria</span>
                <span>🇬🇧 United Kingdom</span>
                <span>🇺🇸 United States</span>
                <span>🇨🇦 Canada</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="laptop">
              <div className="laptop-screen">
                <div className="mock-sidebar">
                  <strong>⚖ Jurix AI</strong>
                  <span>New Conversation</span>
                  <span>Legal Research</span>
                  <span>Saved Sources</span>
                  <span>My Documents</span>
                </div>

                <div className="mock-chat">
                  <div className="mock-topbar">
                    Legal Assistant
                  </div>

                  <div className="mock-chat-content">
                    <span className="mock-badge">
                      JURIX AI
                    </span>

                    <h3>
                      How can I assist you today?
                    </h3>

                    <p>
                      Ask a legal question or explore a principle.
                    </p>

                    <div className="mock-input">
                      Ask anything about the law...
                      <span>↑</span>
                    </div>

                    <small>
                      Jurisdiction: Nigeria ▾
                    </small>
                  </div>
                </div>
              </div>

              <div className="laptop-base"></div>
            </div>
          </div>
        </section>

        <section className="features" id="features">
          <div className="feature">
            <div className="feature-icon">✧</div>
            <h3>AI-Powered Assistance</h3>
            <p>
              Understand legal concepts with clear explanations.
            </p>
          </div>

          <div className="feature">
            <div className="feature-icon">◎</div>
            <h3>Multiple Jurisdictions</h3>
            <p>
              Explore legal systems across different countries.
            </p>
          </div>

          <div className="feature">
            <div className="feature-icon">▤</div>
            <h3>Legal Research</h3>
            <p>
              Research case law, statutes, and legal principles.
            </p>
          </div>

          <div className="feature">
            <div className="feature-icon">♧</div>
            <h3>Built for Everyone</h3>
            <p>
              Designed for students, researchers, and lawyers.
            </p>
          </div>
        </section>
      </main>

      <footer>
        © {new Date().getFullYear()} Jurix AI.
        All rights reserved.
      </footer>
    </div>
  );
}

const path = window.location.pathname;


ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {path === "/signup" ? (
      <GuestRoute><Signup /></GuestRoute>
    ) : path === "/login" ? (
      <GuestRoute><Login /></GuestRoute>
    ) : path === "/verify-email" ? (
      <VerifyEmail />
    ) : path === "/forgot-password" ? (
      <GuestRoute><ForgotPassword /></GuestRoute>
    ) : path === "/reset-password" ? (
      <ResetPassword />
    ) : path === "/dashboard" ? (
      <Dashboard />
    ) : (
      <GuestRoute><App /></GuestRoute>
    )}
  </React.StrictMode>
);