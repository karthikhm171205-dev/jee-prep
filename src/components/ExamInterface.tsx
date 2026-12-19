"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Delete,
  Eraser,
  Send,
  User,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import type {
  AnswerValue,
  NTAStatus,
  QuestionResponseDTO,
  Subject,
  TestAttemptDTO,
} from "@/types/jee";

interface ExamInterfaceProps {
  attemptId: string;
}

interface LocalBackupState {
  timeRemainingSeconds: number;
  activeOrderIndex: number;
  responses: Record<
    string,
    {
      selectedAnswer: AnswerValue;
      ntaStatus: NTAStatus;
      timeSpentSeconds: number;
    }
  >;
  updatedAt: number;
}

const SUBJECT_LABELS: Record<Subject, string> = {
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",
  MATHEMATICS: "Mathematics",
};

function formatCountdownMinutesSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function hasAnswerValue(val: AnswerValue): boolean {
  if (val === null || val === undefined) return false;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === "string") return val.trim().length > 0;
  if (typeof val === "number") return !Number.isNaN(val);
  return false;
}

function getPaletteClass(status: NTAStatus): string {
  switch (status) {
    case "NOT_VISITED":
      return "nta-not-visited";
    case "NOT_ANSWERED":
      return "nta-not-answered";
    case "ANSWERED":
      return "nta-answered";
    case "MARKED_FOR_REVIEW":
      return "nta-marked";
    case "ANSWERED_AND_MARKED":
      return "nta-answered-marked";
  }
}

export function ExamInterface({ attemptId }: ExamInterfaceProps) {
  const router = useRouter();

  const [attempt, setAttempt] = useState<TestAttemptDTO | null>(null);
  const [responses, setResponses] = useState<QuestionResponseDTO[]>([]);
  const [activeSubject, setActiveSubject] = useState<Subject>("PHYSICS");
  const [activeOrderIndex, setActiveOrderIndex] = useState<number>(0);
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const storageKey = `jee_prep_attempt_${attemptId}`;
  const isLoadedRef = useRef(false);
  const submittingRef = useRef(false);
  const responsesRef = useRef<QuestionResponseDTO[]>([]);
  const timeRef = useRef<number>(0);
  const activeOrderRef = useRef<number>(0);
  const dirtyQuestionIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    responsesRef.current = responses;
  }, [responses]);

  useEffect(() => {
    timeRef.current = timeRemainingSeconds;
  }, [timeRemainingSeconds]);

  useEffect(() => {
    activeOrderRef.current = activeOrderIndex;
  }, [activeOrderIndex]);

  const persistLocalBackup = useCallback(
    (
      nextResponses: QuestionResponseDTO[],
      nextTime: number,
      nextOrderIdx: number
    ) => {
      try {
        const map: LocalBackupState["responses"] = {};
        for (const r of nextResponses) {
          map[r.questionId] = {
            selectedAnswer: r.selectedAnswer,
            ntaStatus: r.ntaStatus,
            timeSpentSeconds: r.timeSpentSeconds,
          };
        }
        const payload: LocalBackupState = {
          timeRemainingSeconds: nextTime,
          activeOrderIndex: nextOrderIdx,
          responses: map,
          updatedAt: Date.now(),
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const syncToServer = useCallback(
    async (
      nextResponses?: QuestionResponseDTO[],
      nextTime?: number,
      explicitDirtyIds?: string[]
    ) => {
      if (!isLoadedRef.current || submittingRef.current) return;
      const list = nextResponses ?? responsesRef.current;
      const remTime = nextTime ?? timeRef.current;

      if (explicitDirtyIds) {
        for (const qId of explicitDirtyIds) {
          dirtyQuestionIdsRef.current.add(qId);
        }
      }
      const dirtySet = dirtyQuestionIdsRef.current;
      const toSend =
        dirtySet.size > 0
          ? list.filter((r) => dirtySet.has(r.questionId))
          : [];

      try {
        const res = await fetch(`/api/attempts/${attemptId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            timeRemainingSeconds: remTime,
            responses: toSend.map((r) => ({
              questionId: r.questionId,
              selectedAnswer: r.selectedAnswer,
              ntaStatus: r.ntaStatus,
              timeSpentSeconds: r.timeSpentSeconds,
            })),
          }),
        });
        if (res.ok) {
          for (const sent of toSend) {
            dirtyQuestionIdsRef.current.delete(sent.questionId);
          }
          setLastSyncedAt(new Date().toLocaleTimeString());
        }
      } catch {
        // LocalStorage backup retains state if offline
      }
    },
    [attemptId]
  );

  // Load attempt + merge localStorage recovery if more recent
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/attempts/${attemptId}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to load exam session.");
        }

        if (data.attempt.status === "SUBMITTED") {
          router.replace(`/analysis/${attemptId}`);
          return;
        }

        let loadedResponses: QuestionResponseDTO[] = data.responses ?? [];
        let loadedTime: number = data.attempt.timeRemainingSeconds;
        let loadedIndex = 0;

        // Check localStorage backup for crash/refresh recovery
        try {
          const rawBackup = localStorage.getItem(storageKey);
          if (rawBackup) {
            const backup = JSON.parse(rawBackup) as LocalBackupState;
            if (
              typeof backup.timeRemainingSeconds === "number" &&
              backup.timeRemainingSeconds <= loadedTime
            ) {
              loadedTime = backup.timeRemainingSeconds;
              if (typeof backup.activeOrderIndex === "number") {
                loadedIndex = Math.min(
                  Math.max(0, backup.activeOrderIndex),
                  Math.max(0, loadedResponses.length - 1)
                );
              }
              loadedResponses = loadedResponses.map((r) => {
                const saved = backup.responses?.[r.questionId];
                if (!saved) return r;
                return {
                  ...r,
                  selectedAnswer: saved.selectedAnswer,
                  ntaStatus: saved.ntaStatus,
                  timeSpentSeconds: saved.timeSpentSeconds,
                };
              });
            }
          }
        } catch {
          // Ignore malformed local backup
        }

        // Ensure active question is at least NOT_ANSWERED if NOT_VISITED
        if (loadedResponses[loadedIndex]?.ntaStatus === "NOT_VISITED") {
          loadedResponses = loadedResponses.map((r, idx) =>
            idx === loadedIndex ? { ...r, ntaStatus: "NOT_ANSWERED" } : r
          );
        }

        if (!cancelled) {
          setAttempt(data.attempt);
          setResponses(loadedResponses);
          setTimeRemainingSeconds(loadedTime);
          setActiveOrderIndex(loadedIndex);
          if (loadedResponses[loadedIndex]) {
            setActiveSubject(loadedResponses[loadedIndex].subject);
          } else if (data.attempt.testSnapshot.subjects?.length) {
            setActiveSubject(data.attempt.testSnapshot.subjects[0]);
          }
          isLoadedRef.current = true;
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load exam.");
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [attemptId, router, storageKey]);

  const handleSubmitTest = useCallback(async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const res = await fetch(`/api/attempts/${attemptId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeRemainingSeconds: timeRef.current,
          responses: responsesRef.current.map((r) => ({
            questionId: r.questionId,
            selectedAnswer: r.selectedAnswer,
            ntaStatus: r.ntaStatus,
            timeSpentSeconds: r.timeSpentSeconds,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Submission failed.");
      }

      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }

      router.replace(`/analysis/${attemptId}`);
    } catch (err) {
      submittingRef.current = false;
      setSubmitting(false);
      setError(err instanceof Error ? err.message : "Error submitting test.");
    }
  }, [attemptId, router, storageKey]);

  // 1-second exam countdown + active question time telemetry
  useEffect(() => {
    if (loading || !attempt) return;

    const timer = setInterval(() => {
      if (submittingRef.current) return;

      setTimeRemainingSeconds((prevTime) => {
        const nextTime = Math.max(0, prevTime - 1);

        setResponses((prevRes) => {
          const curIdx = activeOrderRef.current;
          const curItem = prevRes[curIdx];
          if (curItem) {
            dirtyQuestionIdsRef.current.add(curItem.questionId);
          }
          const updated = prevRes.map((r, idx) =>
            idx === curIdx
              ? { ...r, timeSpentSeconds: r.timeSpentSeconds + 1 }
              : r
          );
          persistLocalBackup(updated, nextTime, curIdx);
          return updated;
        });

        if (nextTime === 0) {
          handleSubmitTest();
        }
        return nextTime;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [attempt, loading, persistLocalBackup, handleSubmitTest]);

  // Periodic background DB sync every 15s
  useEffect(() => {
    if (loading || !attempt) return;
    const syncTimer = setInterval(() => {
      syncToServer();
    }, 15000);
    return () => clearInterval(syncTimer);
  }, [attempt, loading, syncToServer]);

  const subjectsInTest = useMemo(() => {
    if (!attempt) return [];
    return attempt.testSnapshot.subjects;
  }, [attempt]);

  const subjectQuestions = useMemo(() => {
    return responses.filter((r) => r.subject === activeSubject);
  }, [responses, activeSubject]);

  const activeResponse = responses[activeOrderIndex] ?? null;
  const activeQuestion = activeResponse?.question ?? null;

  // Status counters (overall test + active subject)
  const overallCounts = useMemo(() => {
    const counts: Record<NTAStatus, number> = {
      NOT_VISITED: 0,
      NOT_ANSWERED: 0,
      ANSWERED: 0,
      MARKED_FOR_REVIEW: 0,
      ANSWERED_AND_MARKED: 0,
    };
    for (const r of responses) {
      counts[r.ntaStatus] += 1;
    }
    return counts;
  }, [responses]);

  const activeSubjectCounts = useMemo(() => {
    const counts: Record<NTAStatus, number> = {
      NOT_VISITED: 0,
      NOT_ANSWERED: 0,
      ANSWERED: 0,
      MARKED_FOR_REVIEW: 0,
      ANSWERED_AND_MARKED: 0,
    };
    for (const r of subjectQuestions) {
      counts[r.ntaStatus] += 1;
    }
    return counts;
  }, [subjectQuestions]);

  const jumpToQuestion = (targetOrderIndex: number) => {
    if (targetOrderIndex < 0 || targetOrderIndex >= responses.length) return;
    const targetSubj = responses[targetOrderIndex].subject;

    dirtyQuestionIdsRef.current.add(activeResponse.questionId);
    setResponses((prev) => {
      const updated = prev.map((r, idx) => {
        if (idx === targetOrderIndex && r.ntaStatus === "NOT_VISITED") {
          dirtyQuestionIdsRef.current.add(r.questionId);
          return { ...r, ntaStatus: "NOT_ANSWERED" as NTAStatus };
        }
        return r;
      });
      persistLocalBackup(updated, timeRef.current, targetOrderIndex);
      return updated;
    });

    setActiveOrderIndex(targetOrderIndex);
    if (targetSubj !== activeSubject) {
      setActiveSubject(targetSubj);
    }
  };

  const handleSelectSubject = (subj: Subject) => {
    setActiveSubject(subj);
    const firstInSubj = responses.find((r) => r.subject === subj);
    if (firstInSubj) {
      jumpToQuestion(firstInSubj.orderIndex);
    }
  };

  const updateCurrentAnswer = (nextAnswer: AnswerValue) => {
    if (!activeResponse) return;
    const answered = hasAnswerValue(nextAnswer);

    dirtyQuestionIdsRef.current.add(activeResponse.questionId);
    setResponses((prev) => {
      const updated = prev.map((r, idx) => {
        if (idx !== activeOrderIndex) return r;
        let nextStatus: NTAStatus = r.ntaStatus;
        if (answered) {
          nextStatus =
            r.ntaStatus === "MARKED_FOR_REVIEW" ||
            r.ntaStatus === "ANSWERED_AND_MARKED"
              ? "ANSWERED_AND_MARKED"
              : "ANSWERED";
        } else {
          nextStatus =
            r.ntaStatus === "ANSWERED_AND_MARKED"
              ? "MARKED_FOR_REVIEW"
              : "NOT_ANSWERED";
        }
        return {
          ...r,
          selectedAnswer: nextAnswer,
          ntaStatus: nextStatus,
        };
      });
      persistLocalBackup(updated, timeRef.current, activeOrderIndex);
      return updated;
    });
  };

  const handleToggleMultiOption = (optId: string) => {
    if (!activeResponse) return;
    const current = Array.isArray(activeResponse.selectedAnswer)
      ? activeResponse.selectedAnswer
      : [];
    const next = current.includes(optId)
      ? current.filter((id) => id !== optId)
      : [...current, optId].sort();
    updateCurrentAnswer(next.length > 0 ? next : null);
  };

  const handleNumericalKeypad = (key: string) => {
    if (!activeResponse) return;
    const currentStr =
      activeResponse.selectedAnswer === null ||
      activeResponse.selectedAnswer === undefined
        ? ""
        : String(activeResponse.selectedAnswer);

    let nextStr = currentStr;
    if (key === "CLEAR") {
      nextStr = "";
    } else if (key === "BACKSPACE") {
      nextStr = currentStr.slice(0, -1);
    } else if (key === "-") {
      nextStr = currentStr.startsWith("-")
        ? currentStr.slice(1)
        : "-" + currentStr;
    } else if (key === ".") {
      if (!currentStr.includes(".")) {
        nextStr = currentStr === "" ? "0." : currentStr + ".";
      }
    } else {
      if (currentStr.length < 12) {
        nextStr = currentStr + key;
      }
    }

    updateCurrentAnswer(nextStr === "" ? null : nextStr);
  };

  const handleSaveAndNext = () => {
    if (!activeResponse) return;
    const answered = hasAnswerValue(activeResponse.selectedAnswer);
    const nextStatus: NTAStatus = answered ? "ANSWERED" : "NOT_ANSWERED";

    const nextIdx =
      activeOrderIndex + 1 < responses.length ? activeOrderIndex + 1 : 0;
    const nextSubj = responses[nextIdx]?.subject ?? activeSubject;

    const updated = responses.map((r, idx) => {
      if (idx === activeOrderIndex) {
        return { ...r, ntaStatus: nextStatus };
      }
      if (idx === nextIdx && r.ntaStatus === "NOT_VISITED") {
        return { ...r, ntaStatus: "NOT_ANSWERED" as NTAStatus };
      }
      return r;
    });

    setResponses(updated);
    setActiveOrderIndex(nextIdx);
    setActiveSubject(nextSubj);
    persistLocalBackup(updated, timeRef.current, nextIdx);
    syncToServer(updated, timeRef.current, [
      activeResponse.questionId,
      ...(responses[nextIdx] ? [responses[nextIdx].questionId] : []),
    ]);
  };

  const handleClearResponse = () => {
    if (!activeResponse) return;
    const updated = responses.map((r, idx) =>
      idx === activeOrderIndex
        ? {
            ...r,
            selectedAnswer: null,
            ntaStatus: "NOT_ANSWERED" as NTAStatus,
          }
        : r
    );
    setResponses(updated);
    persistLocalBackup(updated, timeRef.current, activeOrderIndex);
    syncToServer(updated, timeRef.current, [activeResponse.questionId]);
  };

  const handleMarkForReviewAndNext = () => {
    if (!activeResponse) return;
    const answered = hasAnswerValue(activeResponse.selectedAnswer);
    const nextStatus: NTAStatus = answered
      ? "ANSWERED_AND_MARKED"
      : "MARKED_FOR_REVIEW";

    const nextIdx =
      activeOrderIndex + 1 < responses.length ? activeOrderIndex + 1 : 0;
    const nextSubj = responses[nextIdx]?.subject ?? activeSubject;

    const updated = responses.map((r, idx) => {
      if (idx === activeOrderIndex) {
        return { ...r, ntaStatus: nextStatus };
      }
      if (idx === nextIdx && r.ntaStatus === "NOT_VISITED") {
        return { ...r, ntaStatus: "NOT_ANSWERED" as NTAStatus };
      }
      return r;
    });

    setResponses(updated);
    setActiveOrderIndex(nextIdx);
    setActiveSubject(nextSubj);
    persistLocalBackup(updated, timeRef.current, nextIdx);
    syncToServer(updated, timeRef.current, [
      activeResponse.questionId,
      ...(responses[nextIdx] ? [responses[nextIdx].questionId] : []),
    ]);
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Loading NTA Computer-Based Test Environment...
      </div>
    );
  }

  if (error || !attempt || !activeResponse || !activeQuestion) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-slate-100 p-4 text-center">
        <AlertCircle className="h-8 w-8 text-red-600" />
        <p className="text-sm font-medium text-slate-800">
          {error || "Test session unavailable."}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => router.push(`/login?next=/test/${attemptId}`)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white"
          >
            Sign In
          </button>
          <button
            onClick={() => router.push("/")}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const subjectRelativeIndex =
    subjectQuestions.findIndex((r) => r.orderIndex === activeOrderIndex) + 1;

  const isLowTime = timeRemainingSeconds <= 300; // last 5 mins

  return (
    <div
      className="relative flex h-screen flex-col overflow-hidden bg-slate-900 text-slate-900 select-none"
      style={{
        backgroundImage: "url('/images/iit-entrance.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* NTA Top Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-700/80 bg-[#1e3a5f]/92 px-4 py-2 text-white backdrop-blur-xs">
        <div className="flex items-center gap-3">
          <div className="rounded bg-white/15 px-2.5 py-1 text-xs font-bold tracking-wider uppercase">
            NTA CBT
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight sm:text-base">
              {attempt.testSnapshot.title}
            </h1>
            <p className="text-[11px] text-slate-300">
              Total Marks: {attempt.maxScore} &middot;{" "}
              {responses.length} Questions
              {lastSyncedAt ? ` · Saved ${lastSyncedAt}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Countdown Timer */}
          <div
            className={`flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-sm font-bold ${
              isLowTime
                ? "border-red-400 bg-red-600 text-white animate-pulse"
                : "border-slate-500 bg-slate-900/60 text-amber-300"
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>Time Left: {formatCountdownMinutesSeconds(timeRemainingSeconds)}</span>
          </div>

          {/* Candidate Placeholder */}
          <div className="hidden items-center gap-2 rounded-md bg-white/10 px-2.5 py-1 md:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-200 text-xs font-bold text-slate-900">
              <User className="h-4 w-4" />
            </div>
            <div className="text-xs leading-tight">
              <div className="font-semibold">{attempt.candidateName}</div>
              <div className="text-[10px] text-slate-300">Candidate</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Test
          </button>
        </div>
      </header>

      {/* Subject Tabs Bar */}
      <nav className="flex shrink-0 items-center justify-between border-b border-slate-300/80 bg-[#2b4c7e]/92 px-4 text-white backdrop-blur-xs">
        <div className="flex items-center gap-1 pt-1.5">
          {subjectsInTest.map((subj) => {
            const isActive = subj === activeSubject;
            const subjTotal = responses.filter((r) => r.subject === subj).length;
            const subjAnswered = responses.filter(
              (r) =>
                r.subject === subj &&
                (r.ntaStatus === "ANSWERED" ||
                  r.ntaStatus === "ANSWERED_AND_MARKED")
            ).length;

            return (
              <button
                key={subj}
                type="button"
                onClick={() => handleSelectSubject(subj)}
                className={`rounded-t-md px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? "bg-white text-[#1e3a5f]"
                    : "bg-white/10 text-slate-200 hover:bg-white/20"
                }`}
              >
                {SUBJECT_LABELS[subj]}{" "}
                <span className="ml-1 text-[11px] opacity-80">
                  ({subjAnswered}/{subjTotal})
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden text-xs text-sky-100 sm:block">
          Target IIT &middot; Marking applies per question rule &middot; Auto-saved locally
        </div>
      </nav>

      {/* Main Split Workspace (75% Left Question Area | 25% Right Question Palette) */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT PANEL: 75% width */}
        <section className="flex min-h-0 w-full flex-col border-r border-white/30 bg-slate-950/10 lg:w-3/4">
          {/* Question Sub-Header (NO PYQ Year/Shift shown during exam) */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white/88 px-5 py-2.5 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-bold text-slate-900">
                Question No. {subjectRelativeIndex}
              </span>
              <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
                {activeQuestion.questionType === "SINGLE_CHOICE"
                  ? "Single Correct MCQ"
                  : activeQuestion.questionType === "MULTIPLE_CHOICE"
                    ? "One or More Than One Correct"
                    : "Numerical Value / Integer"}
              </span>
              <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-800">
                {SUBJECT_LABELS[activeQuestion.subject]}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono font-semibold text-emerald-800">
                +{activeQuestion.marksPositive} / -
                {activeQuestion.marksNegative}
                {activeQuestion.partialMarking ? " (Partial)" : ""}
              </span>
              <span className="font-mono text-slate-500">
                Spent: {formatCountdownMinutesSeconds(activeResponse.timeSpentSeconds)}
              </span>
            </div>
          </div>

          {/* Scrollable Question Body & Options */}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 select-text">
            <div className="max-w-2xl space-y-4 rounded-2xl border border-white/75 bg-white/75 p-5 shadow-xl backdrop-blur-xs">
              <div className="text-base text-slate-900">
                <MathText text={activeQuestion.questionText} />
              </div>

              {activeQuestion.imageUrl && (
                <div className="inline-block rounded-lg border border-slate-200 bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeQuestion.imageUrl}
                    alt="Question diagram"
                    className="max-h-60 w-auto object-contain"
                  />
                </div>
              )}

              {/* Answer Input Area */}
              {activeQuestion.questionType === "SINGLE_CHOICE" && (
                <div className="space-y-2.5 pt-2">
                  {activeQuestion.options.map((opt) => {
                    const selected = activeResponse.selectedAnswer === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition ${
                          selected
                            ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${activeQuestion._id}`}
                          checked={selected}
                          onChange={() => updateCurrentAnswer(opt.id)}
                          className="mt-1 h-4 w-4 accent-blue-600"
                        />
                        <span className="font-mono text-sm font-bold text-slate-700">
                          ({opt.id})
                        </span>
                        <div className="flex-1 text-sm text-slate-900">
                          <MathText text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {activeQuestion.questionType === "MULTIPLE_CHOICE" && (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs font-medium text-purple-700">
                    Select one or more correct options (+4 full, partial +3/+2/+1,
                    -2 if any wrong option chosen):
                  </p>
                  {activeQuestion.options.map((opt) => {
                    const selectedArr = Array.isArray(
                      activeResponse.selectedAnswer
                    )
                      ? activeResponse.selectedAnswer
                      : [];
                    const checked = selectedArr.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition ${
                          checked
                            ? "border-purple-600 bg-purple-50/70 ring-1 ring-purple-600"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleMultiOption(opt.id)}
                          className="mt-1 h-4 w-4 accent-purple-700"
                        />
                        <span className="font-mono text-sm font-bold text-slate-700">
                          ({opt.id})
                        </span>
                        <div className="flex-1 text-sm text-slate-900">
                          <MathText text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {activeQuestion.questionType === "NUMERICAL" && (
                <div className="mt-4 max-w-xs rounded-lg border border-slate-300 bg-slate-50 p-4">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Enter Numerical / Integer Answer:
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={
                      activeResponse.selectedAnswer === null ||
                      activeResponse.selectedAnswer === undefined
                        ? ""
                        : String(activeResponse.selectedAnswer)
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^-?\d*\.?\d*$/.test(val)) {
                        updateCurrentAnswer(val === "" ? null : val);
                      }
                    }}
                    placeholder="Type or use keypad"
                    className="mb-3 w-full rounded border border-slate-400 bg-white px-3 py-2 font-mono text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                  />

                  {/* Authentic NTA On-Screen Numeric Keypad */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", "-", "0", "."].map(
                      (k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleNumericalKeypad(k)}
                          className="rounded border border-slate-300 bg-white py-2 font-mono text-sm font-semibold text-slate-800 shadow-2xs hover:bg-slate-100 active:bg-slate-200"
                        >
                          {k}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => handleNumericalKeypad("BACKSPACE")}
                      className="col-span-2 inline-flex items-center justify-center gap-1 rounded border border-slate-300 bg-amber-50 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <Delete className="h-3.5 w-3.5" />
                      Backspace
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNumericalKeypad("CLEAR")}
                      className="rounded border border-slate-300 bg-red-50 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* NTA Bottom Action Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-300/90 bg-slate-100/92 px-5 py-3 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="inline-flex items-center gap-1.5 rounded bg-[#16a34a] px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-xs transition hover:bg-[#15803d]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Save &amp; Next
              </button>

              <button
                type="button"
                onClick={handleClearResponse}
                className="inline-flex items-center gap-1.5 rounded border border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-slate-700 transition hover:bg-slate-50"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Response
              </button>

              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="inline-flex items-center gap-1.5 rounded bg-[#7c3aed] px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-xs transition hover:bg-[#6d28d9]"
              >
                <BookmarkCheck className="h-4 w-4" />
                Mark for Review &amp; Next
              </button>
            </div>

            <div className="text-xs text-slate-500">
              Question {activeOrderIndex + 1} of {responses.length}
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: 25% width Question Palette */}
        <aside className="flex min-h-0 w-full flex-col bg-slate-950/15 lg:w-1/4">
          {/* Live Status Counters Legend */}
          <div className="shrink-0 border-b border-slate-300/80 bg-white/88 p-3.5 backdrop-blur-xs">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              {SUBJECT_LABELS[activeSubject]} Status Summary
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="nta-not-visited inline-flex h-6 w-6 shrink-0 items-center justify-center text-[11px] font-bold">
                  {activeSubjectCounts.NOT_VISITED}
                </span>
                <span className="text-slate-700">Not Visited</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="nta-not-answered inline-flex h-6 w-6 shrink-0 items-center justify-center text-[11px] font-bold">
                  {activeSubjectCounts.NOT_ANSWERED}
                </span>
                <span className="text-slate-700">Not Answered</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="nta-answered inline-flex h-6 w-6 shrink-0 items-center justify-center text-[11px] font-bold">
                  {activeSubjectCounts.ANSWERED}
                </span>
                <span className="text-slate-700">Answered</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="nta-marked inline-flex h-6 w-6 shrink-0 items-center justify-center text-[11px] font-bold">
                  {activeSubjectCounts.MARKED_FOR_REVIEW}
                </span>
                <span className="text-slate-700">Marked for Review</span>
              </div>

              <div className="col-span-2 flex items-center gap-2 pt-0.5">
                <span className="nta-answered-marked inline-flex h-6 w-6 shrink-0 items-center justify-center text-[11px] font-bold">
                  {activeSubjectCounts.ANSWERED_AND_MARKED}
                  <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
                </span>
                <span className="text-slate-700 leading-tight">
                  Answered &amp; Marked for Review{" "}
                  <span className="text-[10px] font-semibold text-emerald-700">
                    (Considered for evaluation)
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Numbered Question Grid */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            <div className="mb-2.5 flex items-center justify-between bg-[#3b6ca8] px-3 py-1.5 text-xs font-semibold text-white">
              <span>{SUBJECT_LABELS[activeSubject]} Palette</span>
              <span>{subjectQuestions.length} Qs</span>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {subjectQuestions.map((r, subjIdx) => {
                const isCurrent = r.orderIndex === activeOrderIndex;
                return (
                  <button
                    key={r._id}
                    type="button"
                    onClick={() => jumpToQuestion(r.orderIndex)}
                    className={`relative flex h-9 w-full items-center justify-center text-xs font-bold transition ${getPaletteClass(
                      r.ntaStatus
                    )} ${
                      isCurrent ? "ring-2 ring-slate-950 ring-offset-1" : ""
                    }`}
                  >
                    {subjIdx + 1}
                    {r.ntaStatus === "ANSWERED_AND_MARKED" && (
                      <span className="absolute right-0.5 bottom-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Overall Attempt Footer */}
          <div className="shrink-0 border-t border-slate-300/80 bg-white/90 px-3.5 py-2.5 text-[11px] text-slate-700 backdrop-blur-xs">
            <div className="flex justify-between">
              <span>Total Attempted (Evaluated):</span>
              <strong className="text-slate-900">
                {overallCounts.ANSWERED + overallCounts.ANSWERED_AND_MARKED} /{" "}
                {responses.length}
              </strong>
            </div>
          </div>
        </aside>
      </div>

      {/* Confirmation Modal on Submit */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Submit Exam &amp; Generate Analysis?
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Once submitted, you cannot change your responses. Both{" "}
              <strong>Answered</strong> and{" "}
              <strong>Answered &amp; Marked for Review</strong> questions will be
              evaluated.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Answered:</span>
                <strong className="text-emerald-700">
                  {overallCounts.ANSWERED}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Ans &amp; Marked:</span>
                <strong className="text-purple-700">
                  {overallCounts.ANSWERED_AND_MARKED}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Marked Only:</span>
                <strong className="text-purple-700">
                  {overallCounts.MARKED_FOR_REVIEW}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Not Answered:</span>
                <strong className="text-red-600">
                  {overallCounts.NOT_ANSWERED}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Not Visited:</span>
                <strong className="text-slate-700">
                  {overallCounts.NOT_VISITED}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Time Left:</span>
                <strong className="font-mono text-slate-900">
                  {formatCountdownMinutesSeconds(timeRemainingSeconds)}
                </strong>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Resume Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitTest}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Evaluating..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
