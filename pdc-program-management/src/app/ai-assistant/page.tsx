"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CaretLeft, CaretRight, CircleNotch, PaperPlaneRight, Sparkle } from "@phosphor-icons/react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
};

const suggestions = [
  "Summarize project risks",
  "Find schedule changes",
  "Create a status update",
];

function messageId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function AiAssistantPage() {
  const reduceMotion = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [viewerName, setViewerName] = useState("Yuanyi");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/ai-assistant", { cache: "no-store", signal: AbortSignal.timeout(7_000) })
      .then(async (statusResponse) => {
        const status = statusResponse.ok ? await statusResponse.json() : null;
        setConfigured(Boolean(status?.configured));
      })
      .catch(() => setConfigured(false));

    fetch("/api/me", { cache: "no-store", signal: AbortSignal.timeout(7_000) })
      .then(async (meResponse) => {
        const me = meResponse.ok ? await meResponse.json() : null;
        if (typeof me?.email === "string") {
          const localPart = me.email.split("@")[0];
          if (localPart) setViewerName(localPart);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
  }, [messages, reduceMotion, sending]);

  async function sendMessage(preset?: string) {
    const text = (preset ?? input).trim();
    if (!text || sending) return;

    const userMessage: Message = { id: messageId(), role: "user", content: text };
    const history = [...messages, userMessage];
    setMessages(history);
    setInput("");
    setSending(true);

    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history
            .filter((message) => !message.error)
            .map(({ role, content }) => ({ role, content })),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || typeof payload?.message !== "string") {
        throw new Error(typeof payload?.error === "string" ? payload.error : "AI service connection failed");
      }
      setConfigured(true);
      setMessages((current) => [
        ...current,
        { id: messageId(), role: "assistant", content: payload.message },
      ]);
    } catch (error) {
      setConfigured(false);
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: "assistant",
          content: error instanceof Error ? error.message : "AI service connection failed",
          error: true,
        },
      ]);
    } finally {
      setSending(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-72px)] overflow-hidden bg-[#F4F6FA]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_82%_14%,rgba(0,102,255,0.09),transparent_34%),radial-gradient(circle_at_60%_90%,rgba(37,99,235,0.06),transparent_30%)]" />

      <AnimatePresence initial={false} mode="wait">
        {collapsed ? (
          <motion.button
            key="assistant-opener"
            type="button"
            aria-label="Open PDC Assistant"
            initial={reduceMotion ? false : { opacity: 0, x: 24, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: 24, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 440, damping: 36 }}
            onClick={() => setCollapsed(false)}
            className="fixed right-0 top-1/2 z-30 grid h-16 w-12 -translate-y-1/2 place-items-center rounded-l-[22px] border border-r-0 border-black/[0.08] bg-white/90 text-[#40506A] shadow-[0_18px_50px_-20px_rgba(11,18,32,0.35)] backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]/40"
          >
            <CaretLeft size={22} weight="bold" />
          </motion.button>
        ) : (
          <motion.aside
            key="assistant-panel"
            initial={reduceMotion ? false : { opacity: 0, x: 36, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: 36, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="absolute inset-y-5 right-5 z-20 flex w-[min(460px,calc(100vw-40px))] flex-col overflow-hidden rounded-[28px] border border-black/[0.08] bg-white/92 shadow-[0_30px_90px_-35px_rgba(11,18,32,0.42)] backdrop-blur-2xl"
          >
            <header className="flex shrink-0 items-center gap-3 border-b border-black/[0.06] px-5 py-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#061B3C] text-white shadow-[0_10px_28px_-12px_rgba(6,27,60,0.55)]">
                <Sparkle size={22} weight="fill" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-[19px] font-semibold tracking-[-0.02em] text-[#0B1220]">PDC Assistant</h1>
                <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#718096]">
                  <span className={`h-2 w-2 rounded-full ${configured === false ? "bg-[#E9A23B]" : "bg-[#21B36B]"}`} />
                  {configured === null ? "Connecting" : configured ? "Online" : "Setup required"}
                </p>
              </div>
              <motion.button
                type="button"
                aria-label="Collapse PDC Assistant"
                whileTap={{ scale: 0.92 }}
                onClick={() => setCollapsed(true)}
                className="grid h-10 w-10 place-items-center rounded-full bg-[#F2F5FA] text-[#52627B] transition-colors hover:bg-[#E9EEF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]/40"
              >
                <CaretRight size={20} weight="bold" />
              </motion.button>
            </header>

            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-6">
              <section>
                <h2 className="text-[21px] font-semibold tracking-[-0.025em] text-[#0B1220]">
                  Hi {viewerName} — how can I help?
                </h2>
                <p className="mt-2 text-[13px] leading-5 text-[#718096]">
                  Ask about schedules, risks, roadmaps, or turn rough notes into an executive-ready update.
                </p>
                <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void sendMessage(suggestion)}
                      disabled={sending}
                      className="shrink-0 rounded-full border border-[#0066FF]/20 bg-[#F8FBFF] px-3 py-2 text-[12px] font-medium text-[#075CD8] transition-colors hover:bg-[#EEF5FF] disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </section>

              <div className="mt-5 space-y-3" aria-live="polite">
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[86%] whitespace-pre-wrap rounded-[18px] px-4 py-3 text-[13px] leading-5 ${
                        message.role === "user"
                          ? "rounded-br-md border border-[#0066FF]/15 bg-[#EEF5FF] text-[#162540]"
                          : message.error
                            ? "rounded-bl-md bg-[#F3F5F8] text-[#53627A]"
                            : "rounded-bl-md bg-[#F3F5F8] text-[#24334D]"
                      }`}
                    >
                      {message.content}
                    </div>
                  </motion.div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-[18px] rounded-bl-md bg-[#F3F5F8] px-4 py-3 text-[12px] text-[#718096]">
                      <CircleNotch className="animate-spin" size={15} /> Thinking…
                    </div>
                  </div>
                )}
              </div>
            </div>

            <footer className="shrink-0 border-t border-black/[0.06] bg-white/80 px-4 pb-3 pt-3 backdrop-blur-xl">
              <div className="flex items-end gap-2 rounded-[18px] border border-black/[0.09] bg-white p-2 shadow-[0_8px_24px_-18px_rgba(11,18,32,0.35)] focus-within:border-[#0066FF]/35 focus-within:ring-4 focus-within:ring-[#0066FF]/[0.06]">
                <textarea
                  ref={inputRef}
                  value={input}
                  rows={1}
                  maxLength={8_000}
                  placeholder="Ask about projects, schedules or risks…"
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                  className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[13px] leading-5 text-[#172033] outline-none placeholder:text-[#9AA6B8]"
                />
                <motion.button
                  type="button"
                  aria-label="Send message"
                  whileTap={{ scale: 0.9 }}
                  disabled={!input.trim() || sending}
                  onClick={() => void sendMessage()}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[#061B3C] text-white shadow-sm transition-colors disabled:bg-[#CBD3DE]"
                >
                  <PaperPlaneRight size={18} weight="fill" />
                </motion.button>
              </div>
              <p className="mt-2 text-center text-[9px] text-[#9AA6B8]">
                AI can make mistakes. Review important project decisions.
              </p>
            </footer>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
