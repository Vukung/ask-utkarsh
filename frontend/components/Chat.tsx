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
import {
  ArrowDownIcon,
  PlusIcon,
  SendIcon,
  SparkleIcon,
  StopIcon,
} from "@/components/Icons";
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

  const ring =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="thin-scrollbar min-h-0 flex-1 overflow-y-auto"
      >
        <div
          role="log"
          aria-label="Conversation"
          aria-busy={streaming}
          className={`mx-auto flex w-full max-w-3xl flex-col ${
            compact ? "gap-5 px-3 py-4" : "gap-7 px-4 py-8"
          }`}
        >
          {messages.length === 0 && (
            <section className={compact ? "pt-2" : "pt-6 sm:pt-14"}>
              <h2
                className={`gemini-gradient-text w-fit font-medium tracking-tight ${
                  compact ? "text-2xl" : "text-4xl sm:text-5xl"
                }`}
              >
                Hi there
              </h2>
              <p
                className={`mt-2 font-medium text-muted-foreground ${
                  compact ? "text-base" : "text-2xl sm:text-3xl"
                }`}
              >
                {OPENING_LINE}
              </p>

              <div
                aria-label="Suggested questions"
                className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                  compact ? "mt-5" : "mt-10"
                } ${compact ? "" : "lg:grid-cols-4"}`}
              >
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void send(q)}
                    className={`flex items-start justify-between gap-3 rounded-2xl bg-surface text-left text-sm transition-colors hover:bg-surface-hover ${ring} ${
                      compact ? "px-4 py-3" : "min-h-28 flex-col p-4"
                    }`}
                  >
                    <span>{q}</span>
                    <SparkleIcon
                      className={`shrink-0 opacity-80 ${compact ? "size-4" : "size-5 self-end"}`}
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p
                  className={`max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-tr-md bg-user-bubble px-4 py-2.5 ${
                    compact ? "text-sm" : "text-[15px]"
                  }`}
                >
                  <span className="sr-only">You: </span>
                  {m.content}
                </p>
              </div>
            ) : (
              <AssistantMessage
                key={m.id}
                compact={compact}
                thinking={m.state === "streaming"}
              >
                {m.content ? <Markdown text={m.content} /> : <ThinkingText />}
                {m.state === "stopped" && (
                  <p className="mt-2 text-xs text-muted-foreground">You stopped this reply</p>
                )}
              </AssistantMessage>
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
          aria-label="Jump to latest"
          className={`absolute bottom-32 left-1/2 inline-flex size-9 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-card shadow-md hover:bg-surface ${ring}`}
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}

      <div className="shrink-0 bg-background">
        <form
          onSubmit={onSubmit}
          className={`mx-auto w-full max-w-3xl ${compact ? "px-3 pt-1" : "px-4 pt-2"}`}
        >
          <div className="flex items-end gap-2 rounded-[28px] bg-surface py-2 pl-5 pr-2 transition-colors focus-within:bg-surface-hover focus-within:ring-1 focus-within:ring-ring/40">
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
              className="thin-scrollbar max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-base outline-none placeholder:text-muted-foreground"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                aria-label="Stop reply"
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-foreground hover:opacity-80 ${ring}`}
              >
                <StopIcon className="size-4" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Send question"
                disabled={trimmedLength === 0}
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-60 ${ring}`}
              >
                <SendIcon className="size-5" />
              </button>
            )}
          </div>
        </form>
        <div
          className={`mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-muted-foreground ${
            compact ? "px-3 pb-2 pt-1.5" : "px-4 pb-3 pt-2"
          }`}
        >
          <p id="ai-note">AI-generated. Please confirm important details with Utkarsh.</p>
          {showCounter && (
            <span aria-live="polite">
              {input.length}/{MAX_USER_CHARS}
            </span>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={newChat}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-foreground hover:bg-surface ${ring}`}
            >
              <PlusIcon className="size-3.5" />
              New chat
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

function AssistantMessage({
  children,
  compact,
  thinking,
}: {
  children: React.ReactNode;
  compact: boolean;
  thinking: boolean;
}) {
  return (
    <div className="flex gap-3 sm:gap-4">
      <div className="flex size-8 shrink-0 items-center justify-center">
        <SparkleIcon className={`size-6 ${thinking ? "sparkle-spin" : ""}`} />
      </div>
      <div
        className={`min-w-0 flex-1 pt-1 leading-relaxed ${compact ? "text-sm" : "text-[15px]"}`}
      >
        <p className="mb-1 text-xs font-medium text-muted-foreground">AI assistant</p>
        {children}
      </div>
    </div>
  );
}

function ThinkingText() {
  return (
    <p role="status" className="animate-pulse text-muted-foreground">
      Thinking…
    </p>
  );
}
