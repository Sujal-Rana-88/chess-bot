"use client";

import { useEffect, useMemo, useState } from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

function createChatId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function Home() {
  const [chatId, setChatId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Generate a stable chatId per browser tab
    const existing = window.sessionStorage.getItem("chess-chat-chatId");
    if (existing) {
      setChatId(existing);
    } else {
      const id = createChatId();
      window.sessionStorage.setItem("chess-chat-chatId", id);
      setChatId(id);
    }
  }, []);

  const canSend = useMemo(
    () => !isSending && input.trim().length > 0,
    [isSending, input]
  );

  async function handleSend(e) {
    e?.preventDefault();
    if (!canSend || !chatId) return;

    const userText = input.trim();
    setInput("");
    setError("");

    const userMessage = { id: Date.now(), role: "user", content: userText };
    setMessages(prev => [...prev, userMessage]);
    setIsSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId, message: userText })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed with ${res.status}`);
      }

      const data = await res.json();
      const botMessage = {
        id: Date.now() + 1,
        role: "assistant",
        content: data.reply || ""
      };
      setMessages(prev => [...prev, botMessage]);
    } catch (err) {
      console.error(err);
      setError(
        err.message ||
          "Something went wrong while talking to the chatbot. Please try again."
      );
      // Rollback last user message on failure
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <main className="page">
      <div className="chat-shell">
        <header className="chat-header">
          <div className="chat-title">
            <span className="dot" />
            <h1>Gemini Chatbot</h1>
          </div>
        </header>

        <section className="chat-window">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <h2>Ask anything about chess</h2>
              <p>
                Try things like: “Who is the highest-rated player?” or
                “When is the next World Cup going to happen?”.
              </p>
            </div>
          ) : (
            <div className="chat-messages">
              {messages.map(msg => (
                <div
                  key={msg.id}
                  className={
                    msg.role === "user" ? "bubble-row bubble-user" : "bubble-row bubble-bot"
                  }
                >
                  <div className="bubble">
                    <div className="bubble-meta">
                      {msg.role === "user" ? "You" : "Gemini Bot"}
                    </div>
                    <div className="bubble-text">{msg.content}</div>
                  </div>
                </div>
              ))}
              {isSending && (
                <div className="bubble-row bubble-bot">
                  <div className="bubble bubble-typing">
                    <div className="dots">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <footer className="chat-footer">
          {error && <div className="error-banner">{error}</div>}
          <form onSubmit={handleSend} className="input-row">
            <input
              className="chat-input"
              placeholder="Type your message..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  handleSend(e);
                }
              }}
            />
            <button
              className="send-button"
              type="submit"
              disabled={!canSend}
            >
              {isSending ? "Sending..." : "Send"}
            </button>
          </form>
        </footer>
      </div>
    </main>
  );
}
