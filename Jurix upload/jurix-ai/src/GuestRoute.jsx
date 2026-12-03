import React, { useState, useEffect } from "react";

const API_URL = "/api";

export default function GuestRoute({ children }) {
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function checkSession() {
      try {
        const response = await fetch(`${API_URL}/me`, {
          credentials: "include",
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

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

  if (checkingSession) {
    return (
      <div className="dashboard-loading">
        <span>⚖</span>
        <h2>Jurix AI</h2>
        <p>Loading your workspace...</p>
      </div>
    );
  }

  return children;
}