"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./page.module.css";

const STORAGE_KEY = "groq-chat-sessions-v1";
const ACTIVE_SESSION_KEY = "groq-chat-active-session-v1";
const DEFAULT_MODEL = "llama-3.1-8b-instant";
const MODELS = [
  "llama-3.1-8b-instant",
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
];

type MessageRole = "user" | "assistant";

type AgentMeta = {
  model: string;
  responseTimeMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

type Message = {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  isError?: boolean;
  meta?: AgentMeta;
};

type Session = {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
};

type GroupedSessions = {
  label: string;
  items: Session[];
};

function id(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeSession(initialModel = DEFAULT_MODEL): Session {
  const now = new Date().toISOString();
  return {
    id: id("session"),
    title: "New session",
    model: initialModel,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function makeTitle(prompt: string): string {
  const normalized = prompt.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return "New session";
  }
  if (normalized.length <= 38) {
    return normalized;
  }
  return `${normalized.slice(0, 38)}...`;
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

function groupSessions(sessions: Session[]): GroupedSessions[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const buckets: Record<string, Session[]> = {
    Today: [],
    Yesterday: [],
    "Previous 7 Days": [],
    Older: [],
  };

  for (const session of sessions) {
    const ageDays = Math.floor(
      (now - new Date(session.updatedAt).getTime()) / dayMs,
    );
    if (ageDays <= 0) {
      buckets.Today.push(session);
      continue;
    }
    if (ageDays === 1) {
      buckets.Yesterday.push(session);
      continue;
    }
    if (ageDays <= 7) {
      buckets["Previous 7 Days"].push(session);
      continue;
    }
    buckets.Older.push(session);
  }

  return Object.entries(buckets)
    .map(([label, items]) => ({ label, items }))
    .filter((group) => group.items.length > 0);
}

function summarizeMessages(messages: Message[]) {
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let latencyTotal = 0;
  let answeredTurns = 0;
  const modelMap: Record<string, { messages: number; tokens: number }> = {};

  for (const message of messages) {
    if (!message.meta) {
      continue;
    }
    promptTokens += message.meta.promptTokens;
    completionTokens += message.meta.completionTokens;
    totalTokens += message.meta.totalTokens;
    latencyTotal += message.meta.responseTimeMs;
    answeredTurns += 1;

    if (!modelMap[message.meta.model]) {
      modelMap[message.meta.model] = { messages: 0, tokens: 0 };
    }
    modelMap[message.meta.model].messages += 1;
    modelMap[message.meta.model].tokens += message.meta.totalTokens;
  }

  const modelUsage = Object.entries(modelMap)
    .map(([model, info]) => ({ model, ...info }))
    .sort((a, b) => b.tokens - a.tokens);

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    answeredTurns,
    avgLatencyMs: answeredTurns === 0 ? 0 : Math.round(latencyTotal / answeredTurns),
    modelUsage,
  };
}

export default function Home() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [mobileUsageOpen, setMobileUsageOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );

  const filteredSessions = useMemo(() => {
    const sorted = [...sessions].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    const value = search.trim().toLowerCase();
    if (!value) {
      return sorted;
    }
    return sorted.filter((session) =>
      session.title.toLowerCase().includes(value),
    );
  }, [sessions, search]);

  const groupedSessions = useMemo(
    () => groupSessions(filteredSessions),
    [filteredSessions],
  );

  const summary = useMemo(
    () => summarizeMessages(activeSession?.messages ?? []),
    [activeSession],
  );

  useEffect(() => {
    function applyHydratedState(nextSessions: Session[], nextActiveSessionId: string) {
      queueMicrotask(() => {
        setSessions(nextSessions);
        setActiveSessionId(nextActiveSessionId);
        setIsHydrated(true);
      });
    }

    const rawSessions = localStorage.getItem(STORAGE_KEY);
    const rawActiveSession = localStorage.getItem(ACTIVE_SESSION_KEY);

    if (rawSessions) {
      try {
        const parsed = JSON.parse(rawSessions) as Session[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const targetId =
            rawActiveSession && parsed.some((item) => item.id === rawActiveSession)
              ? rawActiveSession
              : parsed[0].id;
          applyHydratedState(parsed, targetId);
          return;
        }
      } catch {
        // Ignore malformed local data and reset.
      }
    }

    const fresh = makeSession();
    applyHydratedState([fresh], fresh.id);
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
  }, [sessions, activeSessionId, isHydrated]);

  useEffect(() => {
    if (!threadRef.current) {
      return;
    }
    threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [activeSession?.messages.length, isLoading]);

  function createNewSession() {
    const session = makeSession(activeSession?.model ?? DEFAULT_MODEL);
    setSessions((prev) => [session, ...prev]);
    setActiveSessionId(session.id);
    setError("");
    setInput("");
    setMobileHistoryOpen(false);
  }

  function clearActiveConversation() {
    if (!activeSessionId) {
      return;
    }
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSessionId
          ? {
              ...session,
              title: "New session",
              messages: [],
              updatedAt: new Date().toISOString(),
            }
          : session,
      ),
    );
    setError("");
  }

  function setActiveModel(model: string) {
    if (!activeSessionId) {
      return;
    }
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSessionId ? { ...session, model } : session,
      ),
    );
  }

  async function sendMessage() {
    if (isLoading || !activeSession) {
      return;
    }

    const prompt = input.trim();
    if (!prompt) {
      return;
    }

    const apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY;
    if (!apiKey) {
      setError(
        "Missing NEXT_PUBLIC_GROQ_API_KEY. Add it to your .env.local file.",
      );
      return;
    }

    const userMessage: Message = {
      id: id("msg"),
      role: "user",
      content: prompt,
      timestamp: new Date().toISOString(),
    };

    const requestMessages = [...activeSession.messages, userMessage].map(
      (message) => ({
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content,
      }),
    );

    setInput("");
    setError("");
    setIsLoading(true);

    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSession.id
          ? {
              ...session,
              title:
                session.messages.length === 0 ? makeTitle(prompt) : session.title,
              updatedAt: new Date().toISOString(),
              messages: [...session.messages, userMessage],
            }
          : session,
      ),
    );

    const startedAt = performance.now();

    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: activeSession.model,
            messages: requestMessages,
          }),
        },
      );

      const data = (await response.json()) as {
        model?: string;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string } }>;
      };

      if (!response.ok) {
        throw new Error(
          data.error?.message ?? "Groq request failed. Please try again.",
        );
      }

      const content = data.choices?.[0]?.message?.content?.trim();
      const latency = Math.max(1, Math.round(performance.now() - startedAt));
      const promptTokens = data.usage?.prompt_tokens ?? 0;
      const completionTokens = data.usage?.completion_tokens ?? 0;
      const totalTokens =
        data.usage?.total_tokens ?? promptTokens + completionTokens;

      const assistantMessage: Message = {
        id: id("msg"),
        role: "assistant",
        content: content || "No response text was returned by the model.",
        timestamp: new Date().toISOString(),
        meta: {
          model: data.model ?? activeSession.model,
          responseTimeMs: latency,
          promptTokens,
          completionTokens,
          totalTokens,
        },
      };

      setSessions((prev) =>
        prev.map((session) =>
          session.id === activeSession.id
            ? {
                ...session,
                updatedAt: new Date().toISOString(),
                messages: [...session.messages, assistantMessage],
              }
            : session,
        ),
      );
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : "Unexpected error while calling Groq.";

      setError(message);

      const assistantErrorMessage: Message = {
        id: id("msg"),
        role: "assistant",
        content: `I could not complete your request. ${message}`,
        timestamp: new Date().toISOString(),
        isError: true,
      };

      setSessions((prev) =>
        prev.map((session) =>
          session.id === activeSession.id
            ? {
                ...session,
                updatedAt: new Date().toISOString(),
                messages: [...session.messages, assistantErrorMessage],
              }
            : session,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.mobileTopBar}>
        <button
          className={styles.drawerToggle}
          onClick={() => setMobileHistoryOpen((value) => !value)}
          type="button"
        >
          Sessions
        </button>
        <p className={styles.mobileTitle}>{activeSession?.title ?? "AI Chat"}</p>
        <button
          className={styles.drawerToggle}
          onClick={() => setMobileUsageOpen((value) => !value)}
          type="button"
        >
          Usage
        </button>
      </header>

      <div className={styles.layout}>
        <aside
          className={`${styles.leftSidebar} ${mobileHistoryOpen ? styles.drawerOpen : ""}`}
        >
          <button className={styles.newSessionButton} onClick={createNewSession} type="button">
            + New Session
          </button>

          <input
            className={styles.searchField}
            placeholder="Search sessions..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <div className={styles.sessionGroups}>
            {groupedSessions.map((group) => (
              <section key={group.label} className={styles.sessionGroup}>
                <h3>{group.label}</h3>
                {group.items.map((session) => (
                  <button
                    key={session.id}
                    className={`${styles.sessionItem} ${
                      session.id === activeSessionId ? styles.sessionItemActive : ""
                    }`}
                    onClick={() => {
                      setActiveSessionId(session.id);
                      setMobileHistoryOpen(false);
                    }}
                    type="button"
                  >
                    <span>{session.title}</span>
                    <small>{formatTime(session.updatedAt)}</small>
                  </button>
                ))}
              </section>
            ))}
            {groupedSessions.length === 0 && (
              <p className={styles.emptyState}>No sessions match your search.</p>
            )}
          </div>
        </aside>

        <main className={styles.centerPanel}>
          <div className={styles.conversationHeader}>
            <h2>{activeSession?.title ?? "AI Chat"}</h2>
            <div className={styles.headerControls}>
              <label className={styles.modelSelector}>
                Model
                <select
                  value={activeSession?.model ?? DEFAULT_MODEL}
                  onChange={(event) => setActiveModel(event.target.value)}
                >
                  {MODELS.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className={styles.clearButton}
                onClick={clearActiveConversation}
                type="button"
              >
                Clear Conversation
              </button>
            </div>
          </div>

          <div className={styles.messageThread} ref={threadRef}>
            {(activeSession?.messages ?? []).map((message) => (
              <article
                key={message.id}
                className={`${styles.messageBubble} ${
                  message.role === "user" ? styles.userBubble : styles.agentBubble
                } ${message.isError ? styles.errorBubble : ""}`}
              >
                {message.role === "assistant" ? (
                  <div className={styles.markdownContent}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {message.content}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p>{message.content}</p>
                )}

                <footer className={styles.messageFooter}>
                  <span>{formatTime(message.timestamp)}</span>
                </footer>

                {message.meta && (
                  <div className={styles.responseMetaBar}>
                    <span className={styles.metaPill}>{message.meta.model}</span>
                    <span>Latency {message.meta.responseTimeMs}ms</span>
                    <span>Prompt {formatNumber(message.meta.promptTokens)}</span>
                    <span>Completion {formatNumber(message.meta.completionTokens)}</span>
                    <span>Total {formatNumber(message.meta.totalTokens)}</span>
                  </div>
                )}
              </article>
            ))}

            {isLoading && (
              <article className={`${styles.messageBubble} ${styles.agentBubble}`}>
                <p>Thinking...</p>
              </article>
            )}

            {!isLoading && (activeSession?.messages.length ?? 0) === 0 && (
              <div className={styles.emptyConversation}>
                <h3>Start a new conversation</h3>
                <p>
                  Send a message to the model. Each response will include token
                  usage and latency metadata.
                </p>
              </div>
            )}
          </div>

          {error && <p className={styles.errorText}>{error}</p>}

          <div className={styles.promptInputBar}>
            <label className={styles.modelSelector}>
              Turn Model
              <select
                value={activeSession?.model ?? DEFAULT_MODEL}
                onChange={(event) => setActiveModel(event.target.value)}
              >
                {MODELS.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </label>

            <textarea
              className={styles.promptInput}
              rows={3}
              placeholder="Type your message..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={isLoading}
            />

            <button
              className={styles.sendButton}
              onClick={() => void sendMessage()}
              type="button"
              disabled={isLoading || !input.trim()}
            >
              {isLoading ? "Sending..." : "Send"}
            </button>
          </div>
        </main>

        <aside
          className={`${styles.rightSidebar} ${mobileUsageOpen ? styles.drawerOpen : ""}`}
        >
          <h3>Session Usage</h3>

          <div className={styles.metricCard}>
            <p>Total Tokens</p>
            <strong>{formatNumber(summary.totalTokens)}</strong>
          </div>

          <div className={styles.metricGrid}>
            <div className={styles.metricCard}>
              <p>Prompt</p>
              <strong>{formatNumber(summary.promptTokens)}</strong>
            </div>
            <div className={styles.metricCard}>
              <p>Completion</p>
              <strong>{formatNumber(summary.completionTokens)}</strong>
            </div>
          </div>

          <div className={styles.metricCard}>
            <p>Messages</p>
            <strong>{formatNumber(activeSession?.messages.length ?? 0)}</strong>
            <p>Average response time</p>
            <strong>{summary.avgLatencyMs}ms</strong>
          </div>

          <div className={styles.modelList}>
            <h4>Model Usage</h4>
            {summary.modelUsage.length === 0 && <p>No model data yet.</p>}
            {summary.modelUsage.map((item) => (
              <div key={item.model} className={styles.modelUsageRow}>
                <span>{item.model}</span>
                <span>
                  {item.messages} msgs / {formatNumber(item.tokens)} tokens
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {(mobileHistoryOpen || mobileUsageOpen) && (
        <button
          className={styles.mobileOverlay}
          onClick={() => {
            setMobileHistoryOpen(false);
            setMobileUsageOpen(false);
          }}
          type="button"
          aria-label="Close side panels"
        />
      )}
    </div>
  );
}
