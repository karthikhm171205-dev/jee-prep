"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Flame,
  Gauge,
  Sparkles,
  Target,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MathText } from "@/components/MathText";
import { AiTutorDrawer } from "@/components/AiTutorDrawer";
import type {
  ExamType,
  QuestionResponseDTO,
  Subject,
  TelemetryCategory,
  TestAttemptDTO,
} from "@/types/jee";

interface AnalysisDashboardProps {
  attemptId: string;
}

const SUBJECT_LABELS: Record<Subject, string> = {
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",
  MATHEMATICS: "Mathematics",
};

const TELEMETRY_META: Record<
  TelemetryCategory,
  { label: string; desc: string; color: string; badgeClass: string }
> = {
  FAST_ACCURATE: {
    label: "Fast & Accurate",
    desc: "Solved accurately within ideal time",
    color: "#16a34a",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  SLOW_ACCURATE: {
    label: "Slow & Accurate",
    desc: "Correct, but took above-average time",
    color: "#2563eb",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  RUSHED_WRONG: {
    label: "Rushed & Wrong",
    desc: "Negative marking traps (<= 45s)",
    color: "#dc2626",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  OVERTIME_UNATTEMPTED: {
    label: "Overtime & Unattempted",
    desc: "Time sinks (>= 90s spent, skipped)",
    color: "#d97706",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  NORMAL_WRONG: {
    label: "Wrong (Deliberate)",
    desc: "Incorrect after > 45s",
    color: "#f97316",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
  },
  NORMAL_UNATTEMPTED: {
    label: "Skipped Quickly",
    desc: "Unattempted under 90s",
    color: "#94a3b8",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${rem}s`;
}

function formatAnswerDisplay(val: unknown): string {
  if (val === null || val === undefined || val === "") return "Unattempted";
  if (Array.isArray(val)) return val.length > 0 ? val.join(", ") : "Unattempted";
  return String(val);
}

const emptySubscribe = () => () => {};

export function AnalysisDashboard({ attemptId }: AnalysisDashboardProps) {
  const [attempt, setAttempt] = useState<TestAttemptDTO | null>(null);
  const [responses, setResponses] = useState<QuestionResponseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Filters for Question Review
  const [subjectFilter, setSubjectFilter] = useState<"ALL" | Subject>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "CORRECT" | "INCORRECT" | "UNATTEMPTED" | "MARKED_FOR_REVIEW"
  >("ALL");
  const [examFilter, setExamFilter] = useState<"ALL" | ExamType>("ALL");
  const [chapterFilter, setChapterFilter] = useState<string>("ALL");
  const [conceptFilter, setConceptFilter] = useState<string>("ALL");
  const [expandedSolutions, setExpandedSolutions] = useState<
    Record<string, boolean>
  >({});
  const [tutorResponse, setTutorResponse] =
    useState<QuestionResponseDTO | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/attempts/${attemptId}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to load analysis report.");
        }
        if (!cancelled) {
          setAttempt(data.attempt);
          setResponses(data.responses ?? []);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load report."
          );
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const uniqueChapters = useMemo(() => {
    const set = new Set<string>();
    for (const r of responses) {
      if (r.question?.chapter) set.add(r.question.chapter);
    }
    return Array.from(set).sort();
  }, [responses]);

  const uniqueConcepts = useMemo(() => {
    const set = new Set<string>();
    for (const r of responses) {
      if (
        r.question?.microConcept &&
        (chapterFilter === "ALL" || r.question.chapter === chapterFilter)
      ) {
        set.add(r.question.microConcept);
      }
    }
    return Array.from(set).sort();
  }, [responses, chapterFilter]);

  const filteredResponses = useMemo(() => {
    return responses.filter((r) => {
      const q = r.question;
      if (!q) return false;

      if (subjectFilter !== "ALL" && q.subject !== subjectFilter) return false;
      if (examFilter !== "ALL" && q.examType !== examFilter) return false;
      if (chapterFilter !== "ALL" && q.chapter !== chapterFilter) return false;
      if (conceptFilter !== "ALL" && q.microConcept !== conceptFilter) {
        return false;
      }

      const isAttempted =
        r.ntaStatus === "ANSWERED" || r.ntaStatus === "ANSWERED_AND_MARKED";

      if (statusFilter === "CORRECT" && !r.isCorrect && !r.isPartiallyCorrect) {
        return false;
      }
      if (
        statusFilter === "INCORRECT" &&
        (!isAttempted || r.isCorrect || r.isPartiallyCorrect)
      ) {
        return false;
      }
      if (statusFilter === "UNATTEMPTED" && isAttempted) {
        return false;
      }
      if (
        statusFilter === "MARKED_FOR_REVIEW" &&
        r.ntaStatus !== "MARKED_FOR_REVIEW" &&
        r.ntaStatus !== "ANSWERED_AND_MARKED"
      ) {
        return false;
      }

      return true;
    });
  }, [
    responses,
    subjectFilter,
    statusFilter,
    examFilter,
    chapterFilter,
    conceptFilter,
  ]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Generating Deep Performance &amp; Weak-Concept Diagnostic...
      </div>
    );
  }

  if (error || !attempt || !attempt.analytics) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-4 text-center">
        <AlertTriangle className="h-8 w-8 text-amber-600" />
        <p className="text-sm font-medium text-slate-800">
          {error || "This test attempt has not been submitted yet."}
        </p>
        <div className="flex gap-2">
          <Link
            href={`/login?next=/analysis/${attemptId}`}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
          >
            Sign In
          </Link>
          <Link
            href={`/test/${attemptId}`}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white"
          >
            Resume Test
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
          >
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const analytics = attempt.analytics;

  const subjectChartData = analytics.subjectBreakdown.map((s) => ({
    subject: SUBJECT_LABELS[s.subject],
    "Mains Score": s.mainsScore,
    "Advanced Score": s.advancedScore,
    Accuracy: s.accuracy,
  }));

  const telemetryChartData = (
    Object.keys(TELEMETRY_META) as TelemetryCategory[]
  )
    .map((key) => ({
      key,
      name: TELEMETRY_META[key].label,
      count: analytics.telemetrySummary[key] ?? 0,
      color: TELEMETRY_META[key].color,
    }))
    .filter((d) => d.count > 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                {attempt.testSnapshot.title} &mdash; Performance Diagnostic
              </h1>
              <p className="text-xs text-slate-500">
                Candidate: {attempt.candidateName} &middot; Submitted{" "}
                {attempt.submittedAt
                  ? new Date(attempt.submittedAt).toLocaleString("en-IN")
                  : ""}
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Take Another Mock
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* 1. Scorecard KPI Row */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Score</span>
              <Award className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {analytics.totalScore}{" "}
              <span className="text-sm font-normal text-slate-400">
                / {analytics.maxScore}
              </span>
            </div>
            <div className="mt-1 text-xs font-medium text-blue-700">
              {analytics.percentage}% Score
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Accuracy Rate</span>
              <Target className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {analytics.accuracy}%
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {analytics.correctCount} Correct &middot; {analytics.partialCount}{" "}
              Partial &middot; {analytics.incorrectCount} Wrong
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Attempt Rate</span>
              <Gauge className="h-4 w-4 text-purple-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {analytics.attemptRate}%
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {analytics.unattemptedCount} Unattempted
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Time Utilized</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
              {formatSeconds(analytics.totalTimeSpentSeconds)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Avg{" "}
              {responses.length > 0
                ? formatSeconds(
                    analytics.totalTimeSpentSeconds / responses.length
                  )
                : "0s"}{" "}
              / question
            </div>
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-rose-700">
              <span>Negative Trap Hits</span>
              <Zap className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-rose-900">
              {analytics.telemetrySummary.RUSHED_WRONG}
            </div>
            <div className="mt-1 text-xs text-rose-700">
              Rushed &amp; Wrong (&le;45s) &middot;{" "}
              {analytics.telemetrySummary.OVERTIME_UNATTEMPTED} Time Sinks
            </div>
          </div>
        </section>

        {/* 2. Weak Concept Detector (Top 5 Actionable Focus Engine) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                <Flame className="h-3.5 w-3.5" />
                Weak Concept Detector &middot; Actionable Focus Engine
              </div>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">
                Top 5 Weakest Micro-Concepts to Revise Immediately
              </h2>
              <p className="text-xs text-slate-500">
                Ranked automatically by negative-mark losses, accuracy deficits,
                and overtime time sinks.
              </p>
            </div>
          </div>

          {analytics.topWeakestConcepts.length === 0 ? (
            <p className="text-sm text-slate-600">
              No concept weaknesses detected in this attempt!
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {analytics.topWeakestConcepts.map((wc, idx) => (
                <div
                  key={`${wc.subject}-${wc.chapter}-${wc.microConcept}`}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          wc.priorityLabel === "High Priority Focus"
                            ? "bg-rose-100 text-rose-800"
                            : wc.priorityLabel === "Needs Revision"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {wc.priorityLabel}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                      {wc.microConcept}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {SUBJECT_LABELS[wc.subject]} &rarr; {wc.chapter}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
                      <span>
                        <strong>
                          {wc.correctCount}/{wc.totalQuestions}
                        </strong>{" "}
                        correct ({wc.accuracy}%)
                      </span>
                      {wc.negativeMarksLost > 0 && (
                        <span className="font-semibold text-rose-700">
                          -{wc.negativeMarksLost} neg marks
                        </span>
                      )}
                      <span className="text-slate-500">
                        avg {wc.avgTimeSeconds}s
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const match =
                          responses.find(
                            (r) =>
                              r.question?.microConcept === wc.microConcept &&
                              !r.isCorrect
                          ) ??
                          responses.find(
                            (r) => r.question?.microConcept === wc.microConcept
                          );
                        if (match) setTutorResponse(match);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      <Sparkles className="h-3 w-3" />
                      Ask AI
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Subject & Mains vs Advanced Comparison + Time Telemetry Charts */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Subject + Mains vs Adv Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 className="text-base font-semibold text-slate-900">
              Subject Breakdown: JEE Main vs. JEE Advanced PYQs
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Score contribution across Physics, Chemistry, and Mathematics by
              PYQ difficulty track.
            </p>

            <div className="h-64 w-full">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="Mains Score"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Advanced Score"
                      fill="#7c3aed"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Detailed Subject Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Subject</th>
                    <th className="px-2 py-2">Total</th>
                    <th className="px-2 py-2">Mains PYQs</th>
                    <th className="px-2 py-2">Adv PYQs</th>
                    <th className="px-2 py-2">Accuracy</th>
                    <th className="pl-2 py-2 text-right">Avg Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.subjectBreakdown.map((s) => (
                    <tr key={s.subject}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">
                        {SUBJECT_LABELS[s.subject]}
                      </td>
                      <td className="px-2 py-2 font-mono">
                        {s.score}/{s.maxScore}
                      </td>
                      <td className="px-2 py-2 font-mono text-blue-700">
                        {s.mainsTotal > 0
                          ? `${s.mainsScore}/${s.mainsMaxScore} (${s.mainsCorrect}/${s.mainsTotal})`
                          : "—"}
                      </td>
                      <td className="px-2 py-2 font-mono text-purple-700">
                        {s.advancedTotal > 0
                          ? `${s.advancedScore}/${s.advancedMaxScore} (${s.advancedCorrect}/${s.advancedTotal})`
                          : "—"}
                      </td>
                      <td className="px-2 py-2 font-mono">{s.accuracy}%</td>
                      <td className="pl-2 py-2 text-right font-mono text-slate-600">
                        {s.avgTimeSeconds}s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Time-Management Telemetry */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Timer className="h-4 w-4 text-slate-700" />
              Time-Management Telemetry
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Attempt efficiency segmented by speed and accuracy.
            </p>

            <div className="h-56 w-full">
              {mounted && telemetryChartData.length > 0 && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={telemetryChartData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {telemetryChartData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="mt-2 space-y-2">
              {(
                [
                  "FAST_ACCURATE",
                  "SLOW_ACCURATE",
                  "RUSHED_WRONG",
                  "OVERTIME_UNATTEMPTED",
                ] as TelemetryCategory[]
              ).map((cat) => {
                const meta = TELEMETRY_META[cat];
                const count = analytics.telemetrySummary[cat] ?? 0;
                return (
                  <div
                    key={cat}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <div>
                        <div className="font-semibold text-slate-800">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {meta.desc}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Filterable Question Review with Solutions */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Filter className="h-4 w-4 text-slate-700" />
                Filterable Question Review &amp; Step-by-Step Solutions
              </h2>
              <p className="text-xs text-slate-500">
                Showing {filteredResponses.length} of {responses.length}{" "}
                questions &middot; PYQ Year/Shift tags revealed
              </p>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjectFilter}
                onChange={(e) =>
                  setSubjectFilter(e.target.value as "ALL" | Subject)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Subjects</option>
                <option value="PHYSICS">Physics</option>
                <option value="CHEMISTRY">Chemistry</option>
                <option value="MATHEMATICS">Mathematics</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as
                      | "ALL"
                      | "CORRECT"
                      | "INCORRECT"
                      | "UNATTEMPTED"
                      | "MARKED_FOR_REVIEW"
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="CORRECT">Correct / Partial</option>
                <option value="INCORRECT">Incorrect</option>
                <option value="UNATTEMPTED">Unattempted</option>
                <option value="MARKED_FOR_REVIEW">Marked for Review</option>
              </select>

              <select
                value={examFilter}
                onChange={(e) =>
                  setExamFilter(e.target.value as "ALL" | ExamType)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Mains + Advanced</option>
                <option value="MAINS">JEE Main PYQs</option>
                <option value="ADVANCED">JEE Advanced PYQs</option>
              </select>

              <select
                value={chapterFilter}
                onChange={(e) => {
                  setChapterFilter(e.target.value);
                  setConceptFilter("ALL");
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Chapters</option>
                {uniqueChapters.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={conceptFilter}
                onChange={(e) => setConceptFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Micro-Concepts</option>
                {uniqueConcepts.map((mc) => (
                  <option key={mc} value={mc}>
                    {mc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {filteredResponses.map((r) => {
              const q = r.question!;
              const isAttempted =
                r.ntaStatus === "ANSWERED" ||
                r.ntaStatus === "ANSWERED_AND_MARKED";
              const isExpanded = !!expandedSolutions[r._id];
              const telMeta = TELEMETRY_META[r.telemetryCategory];

              return (
                <div
                  key={r._id}
                  className="rounded-xl border border-slate-200 p-5"
                >
                  {/* Meta Header */}
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-800">
                      Q{r.orderIndex + 1}
                    </span>

                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        q.examType === "MAINS"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-purple-50 text-purple-700"
                      }`}
                    >
                      JEE {q.examType === "MAINS" ? "Main" : "Advanced"}{" "}
                      {q.year}
                      {q.shift ? ` · ${q.shift}` : ""}
                    </span>

                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {SUBJECT_LABELS[q.subject]} &rarr; {q.chapter} &rarr;{" "}
                      <strong>{q.microConcept}</strong>
                    </span>

                    <span
                      className={`rounded border px-2 py-0.5 font-medium ${telMeta.badgeClass}`}
                    >
                      {telMeta.label} ({formatSeconds(r.timeSpentSeconds)})
                    </span>

                    <span className="ml-auto flex items-center gap-1 font-mono font-bold">
                      {r.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />+{r.marksAwarded}
                        </span>
                      ) : r.isPartiallyCorrect ? (
                        <span className="inline-flex items-center gap-1 text-blue-700">
                          <CheckCircle2 className="h-4 w-4" />+{r.marksAwarded}{" "}
                          (Partial)
                        </span>
                      ) : isAttempted ? (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <XCircle className="h-4 w-4" />
                          {r.marksAwarded}
                        </span>
                      ) : (
                        <span className="text-slate-500">0 (Unattempted)</span>
                      )}
                    </span>
                  </div>

                  {/* Question Body */}
                  <div className="text-sm text-slate-900">
                    <MathText text={q.questionText} />
                  </div>

                  {q.imageUrl && (
                    <div className="mt-3 inline-block rounded-lg border border-slate-200 bg-white p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.imageUrl}
                        alt="Question diagram"
                        className="max-h-48 w-auto"
                      />
                    </div>
                  )}

                  {/* Options summary if MCQ */}
                  {q.options && q.options.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt) => {
                        const correctArr = Array.isArray(q.correctAnswer)
                          ? q.correctAnswer
                          : [String(q.correctAnswer)];
                        const userArr = Array.isArray(r.selectedAnswer)
                          ? r.selectedAnswer
                          : r.selectedAnswer
                            ? [String(r.selectedAnswer)]
                            : [];
                        const isOptCorrect = correctArr.includes(opt.id);
                        const isOptSelected = userArr.includes(opt.id);

                        return (
                          <div
                            key={opt.id}
                            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                              isOptCorrect
                                ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                                : isOptSelected
                                  ? "border-rose-300 bg-rose-50/70 text-rose-950"
                                  : "border-slate-200 bg-slate-50/50 text-slate-700"
                            }`}
                          >
                            <span className="font-mono font-bold">
                              ({opt.id})
                            </span>
                            <span className="flex-1">
                              <MathText text={opt.text} />
                            </span>
                            {isOptCorrect && (
                              <span className="font-semibold text-emerald-700">
                                ✓ Correct
                              </span>
                            )}
                            {isOptSelected && !isOptCorrect && (
                              <span className="font-semibold text-rose-700">
                                Your Choice
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Answer Comparison + Toggle Solution */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex flex-wrap gap-4">
                      <span>
                        Your Answer:{" "}
                        <strong className="font-mono text-slate-900">
                          {isAttempted
                            ? formatAnswerDisplay(r.selectedAnswer)
                            : "Unattempted"}
                        </strong>
                      </span>
                      <span>
                        Correct Answer:{" "}
                        <strong className="font-mono text-emerald-700">
                          {formatAnswerDisplay(q.correctAnswer)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTutorResponse(r)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1 font-semibold text-white transition hover:bg-indigo-700"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Ask AI Tutor
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSolutions((prev) => ({
                            ...prev,
                            [r._id]: !prev[r._id],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {isExpanded ? (
                          <>
                            Hide Solution <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Step-by-Step Solution{" "}
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && q.solution && (
                    <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/50 p-4 text-sm text-slate-800">
                      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-blue-800">
                        Detailed Solution
                      </div>
                      <MathText text={q.solution} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <AiTutorDrawer
        attemptId={attemptId}
        targetResponse={tutorResponse}
        onClose={() => setTutorResponse(null)}
      />
    </div>
  );
}
