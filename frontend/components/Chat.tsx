"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import BusyNotice from "@/components/BusyNotice";
import { ArrowDownIcon, PlusIcon, SendIcon, StopIcon } from "@/components/Icons";
import Markdown from "@/components/Markdown";
import {
  MAX_HISTORY,
  MAX_USER_CHARS,
  OPENING_LINE,
  STARTER_QUESTIONS,
} from "@/lib/site";

type Role = "user" | "assistant";
type MessageState = "streaming" | "done" | "stopped";
type Message = { id: number; role: Role; content: string; state: MessageState };
type Problem = "busy" | "invalid" | null;

// Earlier replies are sent back as context; the backend accepts up to 4,000 chars each.
const MAX_ASSISTANT_CHARS = 4000;
const STICK_THRESHOLD_PX = 48;

type ChatProps = {
  /** "embed" is the compact layout used inside the portfolio's iframe. */
  variant?: "full" | "embed";
};

export default function Chat({ variant = "full" }: ChatProps) {
  const compact = variant === "embed";
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [atBottom, setAtBottom] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true); // follow new text unless the visitor scrolled up
  const nextId = useRef(1);

  // ---------- scrolling ----------

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX;
    stickRef.current = near;
    setAtBottom(near);
  };

  useLayoutEffect(() => {
    if (stickRef.current) scrollToBottom();
  }, [messages, problem, scrollToBottom]);

  // Grow the textarea with its content, up to the CSS max height.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // ---------- messages ----------

  const update = (id: number, patch: Partial<Message>) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const remove = (id: number) => setMessages((prev) => prev.filter((m) => m.id !== id));

  async function send(text: string) {
    const question = text.trim();
    if (!question || streaming || question.length > MAX_USER_CHARS) return;

    const userMessage: Message = {
      id: nextId.current++,
      role: "user",
      content: question,
      state: "done",
    };
    const replyId = nextId.current++;

    // Only the most recent turns go to the server; it trims again as a safeguard.
    const history = [...messages, userMessage]
      .filter((m) => m.content.trim())
      .slice(-MAX_HISTORY)
      .map(({ role, content }) => ({ role, content: content.slice(0, MAX_ASSISTANT_CHARS) }));

    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: replyId, role: "assistant", content: "", state: "streaming" },
    ]);
    setInput("");
    setProblem(null);
    setStreaming(true);
    stickRef.current = true;
    setAtBottom(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let received = "";

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        remove(replyId);
        setProblem(res.status === 413 || res.status === 422 ? "invalid" : "busy");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += decoder.decode(value, { stream: true });
        update(replyId, { content: received });
      }
      received += decoder.decode();

      if (received.trim()) {
        update(replyId, { content: received, state: "done" });
      } else {
        remove(replyId);
        setProblem("busy");
      }
    } catch {
      if (controller.signal.aborted) {
        if (received.trim()) update(replyId, { content: received, state: "stopped" });
        else remove(replyId);
      } else if (received.trim()) {
        update(replyId, { content: received, state: "done" });
        setProblem("busy");
      } else {
        remove(replyId);
        setProblem("busy");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStreaming(false);
      }
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function newChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages([]);
    setProblem(null);
    setInput("");
    stickRef.current = true;
    setAtBottom(true);
    inputRef.current?.focus();
  }

  // ---------- input ----------

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  const trimmedLength = input.trim().length;
  const showCounter = input.length > MAX_USER_CHARS * 0.8;

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div
          role="log"
          aria-label="Conversation"
          aria-busy={streaming}
          className={`mx-auto flex w-full max-w-3xl flex-col ${
            compact ? "gap-4 px-3 py-4" : "gap-5 px-4 py-6"
          }`}
        >
          <AssistantBubble>
            <p>{OPENING_LINE}</p>
          </AssistantBubble>

          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Suggested questions">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void send(q)}
                  className="rounded-full border border-border px-3 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg bg-primary px-3.5 py-2 text-sm text-primary-foreground">
                  <span className="sr-only">You: </span>
                  {m.content}
                </p>
              </div>
            ) : (
              <AssistantBubble key={m.id}>
                {m.content ? (
                  <Markdown text={m.content} />
                ) : (
                  <TypingDots />
                )}
                {m.state === "stopped" && (
                  <p className="mt-1 text-xs text-muted-foreground">Stopped</p>
                )}
              </AssistantBubble>
            ),
          )}

          {problem === "busy" && <BusyNotice />}
          {problem === "invalid" && (
            <p role="alert" className="text-sm text-muted-foreground">
              That message could not be sent. Please keep questions under 1,000 characters.
            </p>
          )}
        </div>
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={() => {
            stickRef.current = true;
            setAtBottom(true);
            scrollToBottom(true);
          }}
          className="absolute bottom-36 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowDownIcon className="size-3.5" />
          Jump to latest
        </button>
      )}

      <div className="shrink-0 border-t border-border bg-background">
        <form
          onSubmit={onSubmit}
          className={`mx-auto w-full max-w-3xl ${compact ? "px-3 pt-2" : "px-4 pt-3"}`}
        >
          <div className="flex items-end gap-2 rounded-lg border border-border bg-card p-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
            <label htmlFor="question" className="sr-only">
              Ask about Utkarsh
            </label>
            <textarea
              id="question"
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={MAX_USER_CHARS}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask about Utkarsh"
              aria-describedby="ai-note"
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                aria-label="Stop reply"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <StopIcon className="size-4" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Send question"
                disabled={trimmedLength === 0}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40"
              >
                <SendIcon className="size-4" />
              </button>
            )}
          </div>
        </form>
        <div
          className={`mx-auto flex w-full max-w-3xl items-center justify-between gap-3 text-xs text-muted-foreground ${
            compact ? "px-3 pb-2 pt-1.5" : "px-4 pb-3 pt-2"
          }`}
        >
          <p id="ai-note">AI-generated. Please confirm important details with Utkarsh.</p>
          <div className="flex shrink-0 items-center gap-3">
            {showCounter && (
              <span aria-live="polite">
                {input.length}/{MAX_USER_CHARS}
              </span>
            )}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={newChat}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <PlusIcon className="size-3.5" />
                New chat
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function AssistantBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[92%] text-sm leading-relaxed">
      <p className="mb-1 text-xs font-medium text-muted-foreground">AI assistant</p>
      {children}
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" role="status">
      <span className="sr-only">The assistant is writing a reply</span>
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="size-1.5 animate-pulse rounded-full bg-muted-foreground"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
