"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  RefreshCw,
  Search,
  Target,
  X,
} from "lucide-react";
import type {
  Subject,
  SubjectBreakdown,
  TelemetrySummary,
  TestMode,
  WeakConceptItem,
} from "@/types/jee";

export interface AdminUserSummaryRow {
  _id: string;
  name: string;
  email: string;
  avatarInitials: string;
  targetExam: "MAINS" | "ADVANCED" | "BOTH";
  role: "USER" | "ADMIN";
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
  attemptCount: number;
  submittedCount: number;
  avgPercentage: number | null;
  bestPercentage: number | null;
  lastActiveAt: string | null;
  latestResult: {
    _id: string;
    testTitle: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    accuracy: number;
    submittedAt: string | null;
  } | null;
}

export interface AdminAttemptResult {
  _id: string;
  userId: string | null;
  candidateName: string;
  userEmail: string;
  avatarInitials: string;
  targetExam: "MAINS" | "ADVANCED" | "BOTH";
  testId: string;
  testSnapshot: {
    title: string;
    mode: TestMode;
    durationMinutes: number;
    totalMarks: number;
    subjects: Subject[];
  };
  status: "IN_PROGRESS" | "SUBMITTED";
  startedAt: string;
  submittedAt: string | null;
  updatedAt: string;
  timeRemainingSeconds: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  attemptRate: number;
  summary: {
    correctCount: number;
    incorrectCount: number;
    partialCount: number;
    unattemptedCount: number;
    totalTimeSpentSeconds: number;
    subjectBreakdown: SubjectBreakdown[];
    telemetrySummary?: TelemetrySummary;
    topWeakestConcepts: WeakConceptItem[];
  } | null;
}

const MODE_LABELS: Record<TestMode, string> = {
  OFFICIAL_MAINS: "JEE Main",
  CUSTOM_HYBRID: "Hybrid Mix",
  OFFICIAL_ADVANCED_P1: "JEE Adv P1",
  OFFICIAL_ADVANCED_P2: "JEE Adv P2",
};

const SUBJECT_LABELS: Record<Subject, string> = {
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",
  MATHEMATICS: "Mathematics",
};

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function fetchAdminAttempts(params: {
  userId?: string;
  status?: string;
}): Promise<AdminAttemptResult[]> {
  const qs = new URLSearchParams();
  if (params.userId && params.userId !== "ALL") qs.set("userId", params.userId);
  if (params.status && params.status !== "ALL") qs.set("status", params.status);
  const res = await fetch(`/api/admin/attempts?${qs.toString()}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to load student test results.");
  }
  return (data.attempts ?? []) as AdminAttemptResult[];
}

function AttemptResultCard({
  attempt,
  showStudentInfo = true,
  onSelectStudent,
}: {
  attempt: AdminAttemptResult;
  showStudentInfo?: boolean;
  onSelectStudent?: (userId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isSubmitted = attempt.status === "SUBMITTED";
  const summary = attempt.summary;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {showStudentInfo && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                {attempt.avatarInitials}
              </span>
              {attempt.userId && onSelectStudent ? (
                <button
                  type="button"
                  onClick={() => onSelectStudent(attempt.userId!)}
                  className="font-semibold text-slate-900 underline-offset-2 hover:text-blue-700 hover:underline"
                >
                  {attempt.candidateName}
                </button>
              ) : (
                <span className="font-semibold text-slate-900">
                  {attempt.candidateName}
                </span>
              )}
              {attempt.userEmail && (
                <span className="text-slate-500">({attempt.userEmail})</span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-slate-900">
              {attempt.testSnapshot.title}
            </h4>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {MODE_LABELS[attempt.testSnapshot.mode]}
            </span>
            {isSubmitted ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Submitted
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <Clock className="h-3 w-3" />
                In Progress
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span>Started: {formatDateTime(attempt.startedAt)}</span>
            {isSubmitted && (
              <span>Submitted: {formatDateTime(attempt.submittedAt)}</span>
            )}
            {summary && (
              <span>
                Time Used: {formatDuration(summary.totalTimeSpentSeconds)}
              </span>
            )}
          </div>
        </div>

        {/* Score Summary Box */}
        <div className="flex flex-wrap items-center gap-3">
          {isSubmitted ? (
            <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
              <div>
                <div className="text-[10px] font-medium uppercase text-slate-500">
                  Score
                </div>
                <div className="font-mono text-sm font-bold text-slate-900">
                  {attempt.totalScore} / {attempt.maxScore}
                  <span className="ml-1.5 text-xs font-semibold text-blue-700">
                    ({attempt.percentage.toFixed(1)}%)
                  </span>
                </div>
              </div>
              <div className="h-7 w-px bg-slate-200" />
              <div>
                <div className="text-[10px] font-medium uppercase text-slate-500">
                  Accuracy
                </div>
                <div className="font-mono text-xs font-bold text-emerald-700">
                  {attempt.accuracy.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] font-medium uppercase text-slate-500">
                  Attempted
                </div>
                <div className="font-mono text-xs font-bold text-slate-700">
                  {attempt.attemptRate.toFixed(1)}%
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
              Remaining: {formatDuration(attempt.timeRemainingSeconds)}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {isSubmitted && summary && (
              <button
                type="button"
                onClick={() => setExpanded((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {expanded ? (
                  <>
                    Hide Breakdown
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Breakdown
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            )}

            {isSubmitted && (
              <Link
                href={`/analysis/${attempt._id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Full Report
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Compact Subject & Outcome Strip when submitted */}
      {isSubmitted && summary && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
            Correct: {summary.correctCount}
          </span>
          <span className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
            Incorrect: {summary.incorrectCount}
          </span>
          {summary.partialCount > 0 && (
            <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
              Partial: {summary.partialCount}
            </span>
          )}
          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
            Unattempted: {summary.unattemptedCount}
          </span>

          <span className="mx-1 text-slate-300">|</span>

          {summary.subjectBreakdown.map((sb) => (
            <span
              key={sb.subject}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700"
            >
              {SUBJECT_LABELS[sb.subject]}: {sb.score}/{sb.maxScore} (
              {sb.accuracy.toFixed(0)}%)
            </span>
          ))}
        </div>
      )}

      {/* Expanded Subject & Weak Concept Breakdown */}
      {expanded && summary && (
        <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-3">Subject</th>
                  <th className="px-2 py-1.5">Score</th>
                  <th className="px-2 py-1.5">Correct</th>
                  <th className="px-2 py-1.5">Incorrect</th>
                  <th className="px-2 py-1.5">Unattempted</th>
                  <th className="px-2 py-1.5">Accuracy</th>
                  <th className="py-1.5 pl-2">Avg Time / Q</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {summary.subjectBreakdown.map((sb) => (
                  <tr key={sb.subject}>
                    <td className="py-1.5 pr-3 font-semibold text-slate-900">
                      {SUBJECT_LABELS[sb.subject]}
                    </td>
                    <td className="px-2 py-1.5 font-mono font-semibold text-slate-800">
                      {sb.score} / {sb.maxScore}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-emerald-700">
                      {sb.correct}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-rose-700">
                      {sb.incorrect}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-slate-600">
                      {sb.unattempted}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-slate-800">
                      {sb.accuracy.toFixed(1)}%
                    </td>
                    <td className="py-1.5 pl-2 font-mono text-slate-600">
                      {sb.avgTimeSeconds}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {summary.topWeakestConcepts.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                Top Weakest Concepts Detected
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {summary.topWeakestConcepts.slice(0, 3).map((wc, idx) => (
                  <div
                    key={`${wc.subject}-${wc.chapter}-${wc.microConcept}-${idx}`}
                    className="rounded-lg border border-rose-200 bg-white p-2.5 text-[11px]"
                  >
                    <div className="font-semibold text-slate-900">
                      {wc.microConcept}
                    </div>
                    <div className="text-slate-500">
                      {SUBJECT_LABELS[wc.subject]} &middot; {wc.chapter}
                    </div>
                    <div className="mt-1 font-mono text-rose-700">
                      {wc.correctCount}/{wc.totalQuestions} correct &middot; -
                      {wc.negativeMarksLost} neg &middot; {wc.avgTimeSeconds}s avg
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AllResultsFeed({
  users,
  onOpenStudentResults,
}: {
  users: AdminUserSummaryRow[];
  onOpenStudentResults: (user: AdminUserSummaryRow) => void;
}) {
  const [attempts, setAttempts] = useState<AdminAttemptResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [studentFilter, setStudentFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "SUBMITTED" | "IN_PROGRESS"
  >("ALL");

  const loadAttempts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminAttempts({
        userId: studentFilter,
        status: statusFilter,
      });
      setAttempts(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load student results."
      );
    } finally {
      setLoading(false);
    }
  }, [studentFilter, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminAttempts({
      userId: studentFilter,
      status: statusFilter,
    })
      .then((list) => {
        if (!cancelled) {
          setAttempts(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load student results."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentFilter, statusFilter]);

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return attempts;
    return attempts.filter(
      (a) =>
        a.candidateName.toLowerCase().includes(q) ||
        a.userEmail.toLowerCase().includes(q) ||
        a.testSnapshot.title.toLowerCase().includes(q)
    );
  }, [attempts, searchQuery]);

  const userById = useMemo(
    () => new Map(users.map((u) => [u._id, u])),
    [users]
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Individual Student Test Results ({filteredAttempts.length})
          </h2>
          <p className="text-xs text-slate-500">
            Inspect every student&apos;s score, accuracy, subject breakdown,
            weak concepts, and full diagnostic report after every attempt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="admin-results-search"
              name="adminResultsSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or test..."
              aria-label="Search results"
              className="w-52 rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs focus:border-slate-900 focus:outline-none"
            />
          </div>

          <select
            id="admin-results-student-filter"
            aria-label="Filter by student"
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="max-w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Students</option>
            {users
              .filter((u) => u.attemptCount > 0 || u.role === "USER")
              .map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.submittedCount}/{u.attemptCount})
                </option>
              ))}
          </select>

          <select
            id="admin-results-status-filter"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | "SUBMITTED" | "IN_PROGRESS"
              )
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted Only</option>
            <option value="IN_PROGRESS">In Progress Only</option>
          </select>

          <button
            type="button"
            onClick={loadAttempts}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          Loading student results...
        </div>
      ) : filteredAttempts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500">
          No test attempts found matching your filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAttempts.map((attempt) => (
            <AttemptResultCard
              key={attempt._id}
              attempt={attempt}
              showStudentInfo
              onSelectStudent={(uid) => {
                const match = userById.get(uid);
                if (match) onOpenStudentResults(match);
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function StudentResultsModal({
  user,
  onClose,
}: {
  user: AdminUserSummaryRow;
  onClose: () => void;
}) {
  const [attempts, setAttempts] = useState<AdminAttemptResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStudentAttempts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminAttempts({ userId: user._id });
      setAttempts(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load student results."
      );
    } finally {
      setLoading(false);
    }
  }, [user._id]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminAttempts({ userId: user._id })
      .then((list) => {
        if (!cancelled) {
          setAttempts(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load student results."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user._id]);

  const submittedAttempts = useMemo(
    () => attempts.filter((a) => a.status === "SUBMITTED"),
    [attempts]
  );

  const avgAccuracy = useMemo(() => {
    if (submittedAttempts.length === 0) return null;
    const sum = submittedAttempts.reduce((acc, a) => acc + a.accuracy, 0);
    return Math.round((sum / submittedAttempts.length) * 10) / 10;
  }, [submittedAttempts]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 rounded-t-2xl border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {user.avatarInitials}
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {user.name} &mdash; Attempt Results
              </h3>
              <p className="text-xs text-slate-500">
                {user.email} &middot; Target: {user.targetExam}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadStudentAttempts}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close results modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-white px-6 py-3 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-slate-500">
              <BarChart3 className="h-3 w-3" />
              Attempts
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
              {attempts.length} ({submittedAttempts.length} submitted)
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-slate-500">
              <Award className="h-3 w-3 text-blue-600" />
              Avg Score %
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-blue-700">
              {user.avgPercentage !== null ? `${user.avgPercentage}%` : "—"}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-slate-500">
              <Award className="h-3 w-3 text-emerald-600" />
              Best Score %
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700">
              {user.bestPercentage !== null ? `${user.bestPercentage}%` : "—"}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase text-slate-500">
              <Target className="h-3 w-3 text-amber-600" />
              Avg Accuracy
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
              {avgAccuracy !== null ? `${avgAccuracy}%` : "—"}
            </div>
          </div>
        </div>

        {/* Scrollable Attempt List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading attempt history...
            </div>
          ) : attempts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-xs text-slate-500">
              This student has not started any mock tests yet.
            </div>
          ) : (
            attempts.map((attempt) => (
              <AttemptResultCard
                key={attempt._id}
                attempt={attempt}
                showStudentInfo={false}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
