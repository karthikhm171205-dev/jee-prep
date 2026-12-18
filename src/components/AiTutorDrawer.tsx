"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, User, X } from "lucide-react";
import { MathText } from "@/components/MathText";
import type { QuestionResponseDTO } from "@/types/jee";

interface AiTutorDrawerProps {
  attemptId: string;
  targetResponse: QuestionResponseDTO | null;
  onClose: () => void;
}

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Give me a hint first",
  "Why was my answer wrong?",
  "Explain step-by-step",
  "Key formula & concept",
];

export function AiTutorDrawer({
  attemptId,
  targetResponse,
  onClose,
}: AiTutorDrawerProps) {
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [providerLabel, setProviderLabel] = useState<string>("JEE AI Coach");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const question = targetResponse?.question ?? null;

  useEffect(() => {
    if (!targetResponse || !question) return;
    const isAttempted =
      targetResponse.ntaStatus === "ANSWERED" ||
      targetResponse.ntaStatus === "ANSWERED_AND_MARKED";

    const greeting = targetResponse.isCorrect
      ? `You solved **Q${targetResponse.orderIndex + 1}** (**${question.microConcept}**) correctly! Ask me if you want an alternative faster method or deeper concept recap.`
      : isAttempted
        ? `Let's fix **Q${targetResponse.orderIndex + 1}** on **${question.chapter} → ${question.microConcept}**. Pick a quick option below or ask your exact doubt!`
        : `You left **Q${targetResponse.orderIndex + 1}** (**${question.chapter} → ${question.microConcept}**) unattempted. Want a **spoiler-free hint** first or the **full step-by-step breakdown**?`;

    setMessages([
      {
        id: `init-${targetResponse._id}`,
        role: "assistant",
        content: greeting,
      },
    ]);
    setInput("");
  }, [targetResponse, question]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  if (!targetResponse || !question) return null;

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId,
          questionId: question._id,
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to reach AI Tutor.");
      }

      if (data.provider === "ai-gateway") {
        setProviderLabel("Live AI Gateway");
      } else {
        setProviderLabel("Interactive JEE Coach");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? `Sorry, I hit an error: ${err.message}`
              : "Sorry, could not generate a response right now.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">AI Doubt-Solving Tutor</h3>
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                  {providerLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Q{targetResponse.orderIndex + 1} &middot; {question.chapter}{" "}
                &rarr; {question.microConcept}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Tutor"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Question Context Strip */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-700">
          <div className="line-clamp-3">
            <MathText text={question.questionText} />
          </div>
        </div>

        {/* Messages */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-2.5 ${
                m.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {m.role === "assistant" && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed sm:text-sm ${
                  m.role === "user"
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-900"
                }`}
              >
                <MathText text={m.content} />
              </div>

              {m.role === "user" && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Bot className="h-4 w-4 animate-bounce text-indigo-600" />
              <span>AI Tutor is analyzing the steps...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts + Input */}
        <div className="shrink-0 border-t border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => sendPrompt(q)}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              id="ai-tutor-input"
              name="aiTutorInput"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask your doubt about this question..."
              aria-label="Ask your doubt"
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
