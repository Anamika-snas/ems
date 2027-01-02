"use client";

import {
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  MapPin,
  Rocket,
  RotateCcw,
  Ticket,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CHAT_HISTORY_LIMIT,
  CHAT_MESSAGE_LIMIT,
  type ChatReply,
} from "@/lib/equinox-chat";
import styles from "./equinox-chat.module.css";

const starterQuestions = [
  "What events are coming up?",
  "Show recent events",
  "What is Equinox 2.0?",
];

type Turn = { question: string; reply?: ChatReply };

function Reply({ reply }: { reply: ChatReply }) {
  return (
    <div className={styles.reply}>
      <p className={styles.answer}>
        {reply.answer
          .split(/\*\*([\s\S]+?)\*\*/g)
          .map((part, index) =>
            index % 2 ? <strong key={index}>{part}</strong> : part
          )}
      </p>
      {reply.events.length > 0 && (
        <ul className={styles.events} aria-label="Equinox events">
          {reply.events.map((event) => (
            <li key={event.id}>
              <span>{event.category}</span>
              <strong>{event.name}</strong>
              {event.schedule && (
                <p className={styles.eventMeta}>
                  <CalendarClock size={15} aria-hidden="true" />
                  {event.schedule}
                </p>
              )}
              {event.venue && (
                <p className={styles.eventMeta}>
                  <MapPin size={15} aria-hidden="true" />
                  {event.venue}
                </p>
              )}
              {event.registration && (
                <p className={styles.eventMeta}>
                  <Ticket size={15} aria-hidden="true" />
                  {event.registration}
                </p>
              )}
              {event.description && <p>{event.description}</p>}
              {event.href && (
                <Link className={styles.eventLink} href={event.href}>
                  Event details <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {reply.sources.length > 0 && (
        <ul className={styles.sources} aria-label="Sources">
          {reply.sources.map(({ title, url }, index) => (
            <li key={index}>
              {url === "/events" ? (
                <Link href={url}>
                  {title} <ArrowUpRight size={12} aria-hidden="true" />
                </Link>
              ) : url && /^https?:\/\//i.test(url) ? (
                <a href={url} target="_blank" rel="noreferrer">
                  {title} <ArrowUpRight size={12} aria-hidden="true" />
                </a>
              ) : (
                title
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EquinoxChat() {
  const pathname = usePathname();
  const widget = useRef<HTMLElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const latestQuestion = useRef<HTMLParagraphElement>(null);
  const pendingRequest = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [away, setAway] = useState(false);

  const lastTurn = turns.at(-1);
  const questions =
    lastTurn?.reply?.suggestions.slice(0, 3) ?? starterQuestions;

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && feed.current && latestQuestion.current) {
      feed.current.scrollTop = latestQuestion.current.offsetTop - 16;
    }
  }, [open, turns.length, loading]);

  useEffect(() => () => pendingRequest.current?.abort(), []);

  // Phones: the launcher steps aside while the page scrolls down, so it never
  // stays on top of a button or a table cell, and is back on the way up.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setAway(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Keep the whole panel above the on-screen keyboard, which covers fixed
  // elements instead of moving them. A pinch-zoomed page is left alone.
  useEffect(() => {
    const view = window.visualViewport;
    const box = widget.current;
    if (!open || !view || !box) return;
    const fit = () => {
      const kb = Math.round(window.innerHeight - view.height - view.offsetTop);
      const up = kb > 120 && view.scale < 1.05;
      box.style.setProperty("--kb", up ? `${kb}px` : null);
      box.style.setProperty("--room", up ? `${view.height}px` : null);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      box.style.removeProperty("--kb");
      box.style.removeProperty("--room");
    };
  }, [open]);

  function close() {
    // Phones hide the launcher while the panel is open: show it, then focus.
    flushSync(() => setOpen(false));
    launcher.current?.focus();
  }

  function reset() {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setTurns([]);
    setDraft("");
    setError("");
    setLoading(false);
    composer.current?.focus();
  }

  async function send(question: string) {
    const message = question.trim();
    if (!message || pendingRequest.current) return;

    const request = new AbortController();
    pendingRequest.current = request;
    const completed = turns.filter((turn): turn is Required<Turn> =>
      Boolean(turn.reply)
    );
    setTurns([...completed, { question: message }]);
    setDraft("");
    setError("");
    setLoading(true);
    composer.current?.focus();

    try {
      const result = await fetch("/api/equinox/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({
          message,
          conversation_id: completed.at(-1)?.reply?.conversation_id,
          conversation_history: completed
            .slice(-CHAT_HISTORY_LIMIT / 2)
            .flatMap(({ question, reply }) => [
              { role: "user", content: question },
              { role: "assistant", content: reply.answer.slice(0, 8000) },
            ]),
          event_id: /^\/events\/([\w-]{1,128})\/?$/.exec(pathname ?? "")?.[1],
          catalog_event_id: completed.at(-1)?.reply.catalog_event_id,
        }),
      });
      if (result.status === 429) {
        if (!request.signal.aborted) {
          setError("Give it a moment before sending another question.");
        }
        return;
      }
      if (!result.ok)
        throw new Error("The assistant is unavailable. Try again.");

      const reply: ChatReply = await result.json();
      if (!request.signal.aborted) {
        setTurns([...completed, { question: message, reply }]);
      }
    } catch {
      if (!request.signal.aborted) {
        setError("The assistant is unavailable. Try again.");
      }
    } finally {
      if (pendingRequest.current === request) {
        pendingRequest.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <aside
      ref={widget}
      className={styles.widget}
      data-away={away && !open}
      aria-label="EMS event chat"
    >
      {open && (
        <section
          ref={panel}
          id="equinox-chat-panel"
          role="dialog"
          tabIndex={-1}
          aria-labelledby="equinox-chat-title"
          className={styles.panel}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <header className={styles.header}>
            <div className={styles.heading}>
              <h2 id="equinox-chat-title">EMS Assistant</h2>
              <p>MLRIT campus events</p>
            </div>
            <button
              type="button"
              onClick={reset}
              aria-label="Start a new chat"
              title="Start a new chat"
            >
              <RotateCcw size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close chat"
              title="Close chat"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div ref={feed} className={styles.feed}>
            <div className={styles.ticket}>
              <Ticket size={24} strokeWidth={1.5} aria-hidden="true" />
              <div>
                <p>What’s on campus?</p>
                <span>
                  Find event dates, venues, and details from the EMS listings.
                </span>
              </div>
            </div>
            <div
              role="log"
              aria-label="Conversation"
              className={styles.conversation}
            >
              {turns.map(({ question, reply }, index) => (
                <div className={styles.turn} key={index}>
                  <p
                    className={styles.question}
                    ref={
                      index === turns.length - 1 ? latestQuestion : undefined
                    }
                  >
                    {question}
                  </p>
                  {reply && <Reply reply={reply} />}
                </div>
              ))}
            </div>
            {loading && (
              <p className={styles.status} role="status">
                Looking that up…
              </p>
            )}
            {error && lastTurn && (
              <div className={styles.error}>
                <p role="alert">{error}</p>
                <button
                  type="button"
                  onClick={() => void send(lastTurn.question)}
                >
                  Retry
                </button>
              </div>
            )}
            {!loading && !error && questions.length > 0 && (
              <ul className={styles.prompts} aria-label="Suggested questions">
                {questions.map((question) => (
                  <li key={question}>
                    <button type="button" onClick={() => void send(question)}>
                      {question} <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            <input
              ref={composer}
              aria-label="Ask about campus events"
              placeholder="Ask about a campus event…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={CHAT_MESSAGE_LIMIT}
              autoComplete="off"
              enterKeyHint="send"
            />
            <button
              type="submit"
              aria-label="Send message"
              disabled={!draft.trim() || loading}
            >
              <ArrowUp size={20} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        ref={launcher}
        className={styles.launcher}
        aria-label={open ? "Minimize chat" : "Ask EMS"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "equinox-chat-panel" : undefined}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
      >
        <span className={styles.launcherMark} aria-hidden="true">
          {open ? (
            <ArrowDownRight size={22} />
          ) : (
            <Rocket size={28} strokeWidth={1.65} />
          )}
        </span>
        <span className={styles.launcherLabel} aria-hidden="true">
          {open ? "Minimize chat" : "Ask EMS"}
        </span>
      </button>
    </aside>
  );
}
