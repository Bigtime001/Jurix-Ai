import React, { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./Dashboard.css";

const API_URL = "/api";

function CopyButton({ content }) {
  const [status, setStatus] = useState("idle");
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copyMessage() {
    clearTimeout(timer.current);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
      } else {
        const field = document.createElement("textarea");
        field.value = content;
        field.setAttribute("readonly", "");
        field.style.cssText = "position:fixed;left:0;top:0;opacity:0;";
        const focused = document.activeElement;
        document.body.appendChild(field);
        try {
          field.select();
          field.setSelectionRange(0, field.value.length);
          if (!document.execCommand("copy")) throw new Error("Copy failed");
        } finally {
          field.remove();
          focused?.focus({ preventScroll: true });
        }
      }
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    timer.current = setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    <button type="button" className={`message-copy ${status}`}
      onClick={copyMessage} aria-label="Copy message" title="Copy message">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
        strokeLinejoin="round" aria-hidden="true">
        {status === "copied" ? <path d="M5 12l4 4L19 6" /> : (
          <>
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </>
        )}
      </svg>
      <span role="status">{status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : ""}</span>
    </button>
  );
}

function SettingsDialog({ user, theme, setTheme, apiRequest, onClose, onProfile, onClear }) {
  const ref = useRef(null);
  const lock = useRef(false);
  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => { ref.current.showModal(); }, []);
  async function run(action) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNotice("");
    try { await action(); } catch (err) { setNotice(err.message || "Request failed."); }
    finally { lock.current = false; setBusy(false); }
  }
  const json = (method, body) => ({method, headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
  return <dialog ref={ref} className="settings-dialog" aria-labelledby="settings-title" onCancel={e => { e.preventDefault(); if (!lock.current) onClose(); }}>
    <header><h2 id="settings-title">Settings</h2><button type="button" aria-label="Close settings" disabled={busy} onClick={onClose}>×</button></header>
    <form onSubmit={e => { e.preventDefault(); run(async () => { const data = await apiRequest("/me", json("PATCH", {name: name.trim()})); onProfile(data.user); setNotice("Profile updated."); }); }}>
      <h3>Profile</h3><label>Email<input value={user.email} readOnly /></label>
      <label>Display name<input value={name} onChange={e => setName(e.target.value)} required maxLength={100} /></label>
      <button disabled={busy || !name.trim() || name.trim() === user.name}>Save name</button>
    </form>
    <form onSubmit={e => { e.preventDefault(); if (password !== confirm) return; run(async () => { await apiRequest("/change-password", json("POST", {current_password: current, new_password: password})); window.location.replace("/login"); }); }}>
      <h3>Security</h3><label>Current password<input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required maxLength={128} /></label>
      <label>New password<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={128} /></label>
      <label>Confirm password<input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required maxLength={128} /></label>
      {confirm && confirm !== password && <p>Passwords do not match.</p>}
      <p>Changing your password signs you out of all sessions.</p><button disabled={busy || !current || password.length < 8 || password !== confirm}>Change password</button>
    </form>
    <section><h3>Appearance</h3><div className="theme-options">{["light", "dark", "system"].map(option => <button type="button" key={option} aria-pressed={theme === option} onClick={() => setTheme(option)}>{option}</button>)}</div></section>
    <section><h3>Data management</h3>{deleting ? <><p>Permanently delete all your conversations? This cannot be undone.</p><button type="button" disabled={busy} onClick={() => run(async () => { await apiRequest("/conversations", {method: "DELETE"}); onClear(); setDeleting(false); setNotice("Conversation history cleared."); })} className="settings-danger">Confirm deletion</button> <button type="button" disabled={busy} onClick={() => setDeleting(false)}>Cancel</button></> : <button type="button" disabled={busy} className="settings-danger" onClick={() => setDeleting(true)}>Delete all conversations</button>}</section>
    <p role="status">{busy ? "Working…" : notice}</p><footer>Jurix AI · Beta v0.1</footer>
  </dialog>;
}

export default function Dashboard() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("jurix-theme") || "light"; }
    catch { return "light"; }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    try { localStorage.setItem("jurix-theme", theme); } catch { /* storage unavailable */ }
  }, [theme]);
  const dark = theme === "dark" || (theme === "system" && systemDark);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth > 768
  );

  const [message, setMessage] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [conversationError, setConversationError] = useState("");

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [thinking, setThinking] = useState(false);

  const [menuId, setMenuId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  const actionLock = useRef(false);
  const dialogRef = useRef(null);
  const touchStart = useRef(null);
  const messagesEnd = useRef(null);
  const messageRequest = useRef(null);
  const sendingLock = useRef(false);

  const suggestions = [
    {
      icon: "⚖",
      title: "Explore legal principles",
      description: "Understand complex legal concepts",
      prompt: "Explain a fundamental legal principle."
    },
    {
      icon: "§",
      title: "Analyse case law",
      description: "Explore judgments and precedents",
      prompt: "Help me analyse a legal case."
    },
    {
      icon: "▤",
      title: "Interpret legislation",
      description: "Understand statutory provisions",
      prompt: "Help me interpret a statutory provision."
    },
    {
      icon: "✎",
      title: "Prepare for examinations",
      description: "Study smarter with Jurix",
      prompt: "Help me prepare for my law examination."
    }
  ];

  // Mobile sidebar gestures

  function handleTouchStart(e) {
    touchStart.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY
    };
  }

  function handleTouchEnd(e) {
    if (!touchStart.current) return;

    const deltaX =
      touchStart.current.x - e.changedTouches[0].clientX;

    const deltaY =
      touchStart.current.y - e.changedTouches[0].clientY;

    if (
      window.innerWidth <= 768 &&
      deltaX > 60 &&
      deltaX > Math.abs(deltaY)
    ) {
      setSidebarOpen(false);
    }

    touchStart.current = null;
  }

  function closeMobileSidebar() {
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  }

  // Central API request handler

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include"
    });

    if (response.status === 401) {
      window.location.replace("/login");
      throw new Error("Your session has expired.");
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        typeof data?.detail === "string"
          ? data.detail
          : "Unable to communicate with the server. Please try again later."
      );
    }

    if (data === null) {
      throw new Error("Invalid response from the server.");
    }

    return data;
  }

  // Retrieve authenticated user

  useEffect(() => {
    const controller = new AbortController();

    async function getUser() {
      try {
        const data = await apiRequest("/me", {
          signal: controller.signal
        });

        if (!controller.signal.aborted) {
          setUser(data.user);
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          setError("Unable to load your account.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    getUser();

    return () => controller.abort();
  }, []);

  // Retrieve conversation history

  async function loadConversations(signal) {
    try {
      setConversationError("");

      const data = await apiRequest("/conversations", {
        signal
      });

      if (!signal?.aborted) {
        setConversations(data);
      }

      return data;
    } catch (err) {
      if (err.name !== "AbortError") {
        setConversationError("Unable to load conversations.");
      }

      return null;
    } finally {
      if (!signal?.aborted) {
        setLoadingConversations(false);
      }
    }
  }

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();

    loadConversations(controller.signal);

    return () => controller.abort();
  }, [user]);

  // Scroll to the latest message

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({
      behavior: sendingMessage ? "auto" : "smooth",
      block: "end"
    });
  }, [messages, sendingMessage, thinking]);

  // Cancel pending requests when leaving the dashboard

  useEffect(() => {
    return () => messageRequest.current?.abort();
  }, []);

  // Start a new conversation

  function newConversation() {
    if (sendingLock.current) return;

    messageRequest.current?.abort();

    setActiveConversation(null);
    setMessages([]);
    setMessage("");
    setError("");
    setHistoryError("");
    setLoadingMessages(false);
    setThinking(false);
    setMenuId(null);

    closeMobileSidebar();
  }

  // Open an existing conversation

  async function openConversation(conversation) {
    if (sendingLock.current || !conversation) return;

    messageRequest.current?.abort();

    const controller = new AbortController();
    messageRequest.current = controller;

    setActiveConversation(conversation);
    setMessages([]);
    setMessage("");
    setError("");
    setHistoryError("");
    setLoadingMessages(true);
    setThinking(false);

    closeMobileSidebar();

    try {
      const data = await apiRequest(
        `/conversations/${conversation.id}/messages`,
        { signal: controller.signal }
      );

      if (!controller.signal.aborted) {
        setMessages(data);
      }
    } catch (err) {
      if (
        err.name !== "AbortError" &&
        !controller.signal.aborted
      ) {
        setHistoryError(
          "Unable to load messages. Please try again."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingMessages(false);
      }
    }
  }

  // Send message and stream the AI response

  async function handleSubmit(e) {
    e.preventDefault();

    const content = message.trim();

    if (
      !content ||
      actionLock.current ||
      dialog ||
      sendingLock.current ||
      loadingMessages ||
      loadingConversations ||
      historyError ||
      loggingOut
    ) return;

    sendingLock.current = true;

    setSendingMessage(true);
    setThinking(true);
    setError("");
    setMenuId(null);

    const pendingId = `pending-${Date.now()}`;
    const streamId = `stream-${Date.now()}`;

    messageRequest.current?.abort();

    const controller = new AbortController();
    messageRequest.current = controller;

    let conversation = activeConversation;
    let accumulated = "";
    let userMessageSaved = false;
    let completed = false;
    let posted = false;
    let reader = null;

    // Display the user's message immediately

    setMessages(previous => [
      ...previous,
      {
        id: pendingId,
        role: "user",
        content
      }
    ]);

    setMessage("");

    // Process individual streaming events

    function handleEvent(event) {
      if (completed) {
        throw new Error("Unexpected event after stream completion.");
      }

      if (event.type === "user_message") {
        if (!event.message?.id) {
          throw new Error("Invalid saved message.");
        }

        userMessageSaved = true;

        setMessages(previous =>
          previous.map(item =>
            item.id === pendingId
              ? event.message
              : item
          )
        );

        return;
      }

      if (event.type === "chunk") {
        if (typeof event.content !== "string") {
          throw new Error("Invalid AI response chunk.");
        }

        if (!event.content) return;

        accumulated += event.content;

        const currentContent = accumulated;

        setThinking(false);

        setMessages(previous => {
          const existing = previous.some(
            item => item.id === streamId
          );

          if (existing) {
            return previous.map(item =>
              item.id === streamId
                ? {
                    ...item,
                    content: currentContent
                  }
                : item
            );
          }

          return [
            ...previous,
            {
              id: streamId,
              role: "assistant",
              content: currentContent,
              streaming: true
            }
          ];
        });

        return;
      }

      if (event.type === "done") {
        if (!event.message?.id) {
          throw new Error("Invalid completed AI response.");
        }

        completed = true;
        setThinking(false);

        setMessages(previous => {
          const existing = previous.some(
            item => item.id === streamId
          );

          if (existing) {
            return previous.map(item =>
              item.id === streamId
                ? event.message
                : item
            );
          }

          return [...previous, event.message];
        });

        return;
      }

      if (event.type === "error") {
        throw new Error(
          typeof event.message === "string"
            ? event.message
            : "The AI response was interrupted."
        );
      }
    }

    try {
      // Create a conversation if necessary

      if (!conversation) {
        conversation = await apiRequest("/conversations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ jurisdiction: "Nigeria" }),
          signal: controller.signal
        });

        setActiveConversation(conversation);

        setConversations(previous => [
          conversation,
          ...previous
        ]);
      }

      // Request a streamed response

      posted = true;

      const response = await fetch(
        `${API_URL}/conversations/${conversation.id}/messages`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/x-ndjson"
          },
          body: JSON.stringify({ content }),
          signal: controller.signal
        }
      );

      if (response.status === 401) {
        window.location.replace("/login");
        throw new Error("Your session has expired.");
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        throw new Error(
          typeof data?.detail === "string"
            ? data.detail
            : "Unable to send your message."
        );
      }

      if (!response.body) {
        throw new Error(
          "Streaming is unavailable in this browser."
        );
      }

      const contentType =
        response.headers.get("content-type") || "";

      if (!contentType.includes("application/x-ndjson")) {
        throw new Error("Unexpected server response format.");
      }

      reader = response.body.getReader();

      const decoder = new TextDecoder("utf-8");

      let buffer = "";

      // Read streamed chunks from FastAPI

      while (true) {
        const { value, done } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, {
          stream: true
        });

        const lines = buffer.split("\n");

        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;

          const event = JSON.parse(line);

          handleEvent(event);
        }
      }

      // Process any remaining buffered data

      buffer += decoder.decode();

      if (buffer.trim()) {
        handleEvent(JSON.parse(buffer));
      }

      if (!completed) {
        throw new Error(
          "The connection closed before the response was completed."
        );
      }

    } catch (err) {
      if (err.name !== "AbortError") {
        setMessages(previous =>
          previous
            .filter(item => item.id !== pendingId)
            .map(item =>
              item.id === streamId
                ? {
                    ...item,
                    streaming: false,
                    interrupted: true
                  }
                : item
            )
        );

        if (!posted && !userMessageSaved) {
          setMessage(content);
        }

        if (posted && !completed) {
          setError(
            `${err.message || "Unable to complete the response."} ` +
            "Reopen the conversation to check saved messages before resending."
          );
        } else {
          setError(
            err.message || "Unable to send your message."
          );
        }
      }

    } finally {
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          // The stream may already be closed.
        }

        reader.releaseLock();
      }

      setThinking(false);

      // Refresh conversation titles and ordering

      if (!controller.signal.aborted) {
        const updatedConversations = await loadConversations(
          controller.signal
        );

        const updatedConversation = updatedConversations?.find(
          item => item.id === conversation?.id
        );

        if (updatedConversation) {
          setActiveConversation(updatedConversation);
        }
      }

      sendingLock.current = false;
      setSendingMessage(false);

      if (messageRequest.current === controller) {
        messageRequest.current = null;
      }
    }
  }

  // Close conversation menu

  useEffect(() => {
    function outside(e) {
      if (!e.target.closest(".conversation-entry")) {
        setMenuId(null);
      }
    }

    function escape(e) {
      if (e.key === "Escape") {
        setMenuId(null);
      }
    }

    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  // Manage rename and delete dialogs

  useEffect(() => {
    if (dialog && !dialogRef.current?.open) {
      dialogRef.current?.showModal();
    }

    if (!dialog && dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [dialog]);

  function openAction(type, conversation) {
    if (
      sendingLock.current ||
      actionLock.current ||
      loggingOut
    ) return;

    setMenuId(null);
    setDialogError("");
    setRenameTitle(conversation.title);

    setDialog({
      type,
      conversation
    });
  }

  function closeDialog() {
    if (!actionLock.current) {
      setDialog(null);
    }
  }

  // Rename or delete conversation

  async function confirmAction(e) {
    e.preventDefault();

    if (
      !dialog ||
      actionLock.current ||
      sendingLock.current
    ) return;

    const { type, conversation } = dialog;
    const title = renameTitle.trim();

    if (type === "rename" && !title) {
      setDialogError("Please enter a title.");
      return;
    }

    actionLock.current = true;

    setSavingAction(true);
    setDialogError("");

    try {
      if (type === "rename") {
        const updated = await apiRequest(
          `/conversations/${conversation.id}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ title })
          }
        );

        setConversations(previous =>
          previous.map(item =>
            item.id === updated.id
              ? updated
              : item
          )
        );

        setActiveConversation(previous =>
          previous?.id === updated.id
            ? updated
            : previous
        );

      } else {
        await apiRequest(
          `/conversations/${conversation.id}`,
          {
            method: "DELETE"
          }
        );

        setConversations(previous =>
          previous.filter(
            item => item.id !== conversation.id
          )
        );

        if (activeConversation?.id === conversation.id) {
          newConversation();
        }
      }

      setDialog(null);

    } catch (err) {
      setDialogError(
        err.message || "Unable to complete action."
      );

    } finally {
      actionLock.current = false;
      setSavingAction(false);
    }
  }

  // Logout

  async function handleLogout() {
    if (
      loggingOut ||
      sendingLock.current ||
      actionLock.current
    ) return;

    setLoggingOut(true);
    setError("");

    try {
      await apiRequest("/logout", {
        method: "POST"
      });

      window.location.replace("/login");

    } catch (err) {
      setError("Unable to log out. Please try again.");

    } finally {
      setLoggingOut(false);
    }
  }

  // Loading screen

  if (loading) {
    return (
      <div className="dashboard-loading">
        <span>⚖</span>
        <h2>Jurix AI</h2>
        <p>Loading your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="dashboard-loading">
        <h2>Unable to load workspace</h2>

        <p>{error}</p>

        <button onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  const hasMessages = messages.length > 0;

  return (
    <div
      className={`dashboard ${
        sidebarOpen ? "" : "sidebar-closed"
      } ${dark ? "theme-dark" : ""}`}
    >

      {/* Sidebar */}

      <aside
        className="dashboard-sidebar"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
      >

        <div className="sidebar-header">

          <a href="/dashboard" className="dashboard-logo">
            <span>⚖</span> Jurix AI
          </a>

          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            ‹
          </button>

        </div>

        <button
          className="new-conversation"
          onClick={newConversation}
          disabled={
            sendingMessage ||
            loggingOut ||
            savingAction
          }
        >
          <span>+</span> New conversation
        </button>

        <div className="conversation-section">

          <h3>Recent Conversation</h3>

          {conversationError && (
            <p
              className="empty-conversations"
              role="alert"
            >
              {conversationError}
            </p>
          )}

          {loadingConversations ? (

            <p className="empty-conversations">
              Loading conversations...
            </p>

          ) : conversations.length === 0 ? (

            <p className="empty-conversations">
              Your conversations will appear here.
            </p>

          ) : (

            <div className="conversation-list">

              {conversations.map(conversation => (

                <div
                  className="conversation-entry"
                  key={conversation.id}
                >

                  <button
                    className={`conversation-item ${
                      activeConversation?.id === conversation.id
                        ? "active"
                        : ""
                    }`}
                    onClick={() => {
                      setMenuId(null);
                      openConversation(conversation);
                    }}
                    disabled={
                      sendingMessage ||
                      loggingOut ||
                      savingAction
                    }
                    aria-pressed={
                      activeConversation?.id === conversation.id
                    }
                    title={conversation.title}
                  >

                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={{
                        flexShrink: 0,
                        color: "#b5cec0"
                      }}
                    >
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>

                    <span>{conversation.title}</span>

                  </button>

                  <button
                    type="button"
                    className="conversation-more"
                    aria-label={`Options for ${conversation.title}`}
                    aria-expanded={
                      menuId === conversation.id
                    }
                    disabled={
                      sendingMessage ||
                      loggingOut ||
                      savingAction ||
                      loadingConversations
                    }
                    onClick={() =>
                      setMenuId(previous =>
                        previous === conversation.id
                          ? null
                          : conversation.id
                      )
                    }
                  >
                    ⋯
                  </button>

                  {menuId === conversation.id && (

                    <div className="conversation-menu">

                      <button
                        type="button"
                        onClick={() =>
                          openAction("rename", conversation)
                        }
                      >
                        Rename
                      </button>

                      <button
                        type="button"
                        className="delete-option"
                        onClick={() =>
                          openAction("delete", conversation)
                        }
                      >
                        Delete
                      </button>

                    </div>

                  )}

                </div>

              ))}

            </div>

          )}

        </div>

        <div className="sidebar-bottom">

          <button
            className="dashboard-settings"
            disabled={sendingMessage || savingAction || loggingOut || loadingMessages || loadingConversations}
            onClick={() => { closeMobileSidebar(); setSettingsOpen(true); }}
          >
            <span>⚙</span> Settings
          </button>

          <div className="account-section">

            <div className="account-avatar">
              {user.name.charAt(0).toUpperCase()}
            </div>

            <div className="account-details">

              <span className="account-name">
                {user.name}
              </span>

            </div>

            <button
              className="logout-button"
              onClick={handleLogout}
              disabled={
                loggingOut ||
                sendingMessage ||
                savingAction
              }
              title="Log out"
              aria-label="Log out"
            >
              {loggingOut ? "..." : "↪"}
            </button>

          </div>

        </div>

      </aside>

      {/* Main workspace */}

      <main className="dashboard-main">

        <header className="workspace-header">

          <div className="workspace-heading">

            {!sidebarOpen && (

              <button
                className="open-sidebar"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
              >
                ☰
              </button>

            )}

            <span>
              {activeConversation
                ? activeConversation.title
                : "Legal workspace"}
            </span>

          </div>

          <span className="jurisdiction-select">
              🇳🇬 Nigerian Law
            </span>

        </header>

        <div
          className={`workspace-content ${
            hasMessages ? "chat-active" : ""
          }`}
        >

          {loadingMessages ? (

            <div className="messages-loading">
              Loading conversation...
            </div>

          ) : historyError ? (

            <div
              className="messages-loading"
              role="alert"
            >

              <p>{historyError}</p>

              <button
                onClick={() =>
                  openConversation(activeConversation)
                }
              >
                Try again
              </button>

            </div>

          ) : hasMessages ? (

            /* Conversation messages */

            <div className="messages-container">

              {messages.map(item => (

                <div
                  key={item.id}
                  className={`message-row ${item.role}`}
                >

                  {item.role === "assistant" && (

                    <div className="assistant-avatar">
                      ⚖
                    </div>

                  )}

                  <div
                    className={`message-bubble ${item.role}`}
                  >

                    {item.role === "assistant" ? (

                      <>
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          skipHtml
                          components={{
                            table: ({ node, ...props }) => (
                              <div className="markdown-table">
                                <table {...props} />
                              </div>
                            ),
                            img: () => null
                          }}
                        >
                          {item.content}
                        </ReactMarkdown>

                        {item.interrupted && (
                          <p>
                            <em>
                              Response interrupted or save unconfirmed.
                            </em>
                          </p>
                        )}
                      </>

                    ) : item.content}

                    {!item.streaming && (
                      <div className="message-actions">
                        <CopyButton content={item.content} />
                      </div>
                    )}

                  </div>

                </div>

              ))}

              {/* Thinking indicator */}

              {thinking && (

                <div
                  className="message-row assistant"
                  role="status"
                >

                  <div className="assistant-avatar">
                    ⚖
                  </div>

                  <div className="thinking-indicator">

                    <span>Jurix AI is thinking</span>

                    <span
                      className="thinking-dots"
                      aria-hidden="true"
                    >
                      <i />
                      <i />
                      <i />
                    </span>

                  </div>

                </div>

              )}

              <div ref={messagesEnd} />

            </div>

          ) : (

            <>

              <div className="welcome-section">

                <div className="welcome-icon">
                  ⚖
                </div>

                <h1>
                  Welcome, {user.name.split(" ")[0]}.
                </h1>

                <p>
                  What legal question are we exploring today?
                </p>

              </div>

              <div className="suggestion-grid">

                {suggestions.map(suggestion => (

                  <button
                    key={suggestion.title}
                    className="suggestion-card"
                    disabled={sendingMessage}
                    onClick={() => {
                      setMessage(suggestion.prompt);
                      setError("");
                    }}
                  >

                    <span className="suggestion-icon">
                      {suggestion.icon}
                    </span>

                    <div>

                      <h3>{suggestion.title}</h3>

                      <p>{suggestion.description}</p>

                    </div>

                  </button>

                ))}

              </div>

            </>

          )}

          {/* Chat input */}

          <div className="chat-section">

            {error && (

              <p
                className="dashboard-error"
                role="alert"
              >
                {error}
              </p>

            )}

            <form
              className="chat-input-container"
              onSubmit={handleSubmit}
            >

              <textarea
                onKeyDown={e => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();

                    e.currentTarget.form.requestSubmit();
                  }
                }}
                placeholder="Ask anything about Nigerian law..."
                value={message}
                onChange={e => {
                  setMessage(e.target.value);
                  setError("");
                }}
                rows={2}
                maxLength={20000}
                disabled={
                  sendingMessage ||
                  loadingMessages ||
                  !!historyError ||
                  loggingOut
                }
                aria-label="Your legal question"
              />

              <button
                type="submit"
                className="send-message"
                disabled={
                  !message.trim() ||
                  sendingMessage ||
                  loadingMessages ||
                  loadingConversations ||
                  !!historyError ||
                  loggingOut
                }
                aria-label="Send message"
              >
                {sendingMessage ? "..." : "↑"}
              </button>

            </form>

            <p className="workspace-footer">
              Legal intelligence, reimagined.
            </p>

          </div>

        </div>

      </main>

      {settingsOpen && <SettingsDialog user={user} theme={theme} setTheme={setTheme}
        apiRequest={apiRequest} onClose={() => setSettingsOpen(false)}
        onProfile={setUser} onClear={() => { newConversation(); setConversations([]); }} />}

      {/* Rename and delete dialog */}

      <dialog
        ref={dialogRef}
        className="conversation-dialog"
        aria-labelledby="conversation-dialog-title"
        onCancel={e => {
          e.preventDefault();
          closeDialog();
        }}
      >

        {dialog && (

          <form onSubmit={confirmAction}>

            <h2 id="conversation-dialog-title">
              {dialog.type === "rename"
                ? "Rename conversation"
                : "Delete conversation?"}
            </h2>

            {dialog.type === "rename" ? (

              <>

                <label htmlFor="rename-title">
                  Conversation title
                </label>

                <input
                  id="rename-title"
                  autoFocus
                  value={renameTitle}
                  onChange={e =>
                    setRenameTitle(e.target.value)
                  }
                  maxLength={100}
                  required
                  disabled={savingAction}
                />

              </>

            ) : (

              <p>
                Delete “{dialog.conversation.title}” and all
                its messages? This cannot be undone.
              </p>

            )}

            {dialogError && (

              <p
                className="dialog-error"
                role="alert"
              >
                {dialogError}
              </p>

            )}

            <div className="dialog-actions">

              <button
                type="button"
                autoFocus={dialog.type === "delete"}
                onClick={closeDialog}
                disabled={savingAction}
              >
                Cancel
              </button>

              <button
                type="submit"
                className={
                  dialog.type === "delete"
                    ? "dialog-delete"
                    : "dialog-save"
                }
                disabled={
                  savingAction ||
                  (
                    dialog.type === "rename" &&
                    !renameTitle.trim()
                  )
                }
              >
                {savingAction
                  ? "Please wait..."
                  : dialog.type === "rename"
                    ? "Save"
                    : "Delete"}
              </button>

            </div>

          </form>

        )}

      </dialog>

    </div>
  );
}