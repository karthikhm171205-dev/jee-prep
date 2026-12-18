"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  Database,
  FileUp,
  Flame,
  Layers,
  Trash2,
  User,
} from "lucide-react";
import type { Subject, TestAttemptDTO, TestMode } from "@/types/jee";

interface BuiltInTest {
  _id: string;
  title: string;
  description: string;
  presetKey?: string;
  mode: TestMode;
  durationMinutes: number;
  subjects: Subject[];
  difficultyRatio: {
    mainsPercent: number;
    advancedPercent: number;
  };
  questionCount: number;
  totalMarks: number;
}

interface HealthData {
  connected: boolean;
  totalQuestions: number;
  subjectCounts: Record<Subject, number>;
  examCounts: { MAINS: number; ADVANCED: number };
}

const MODE_LABELS: Record<TestMode, string> = {
  CUSTOM_HYBRID: "Hybrid Mix",
  OFFICIAL_MAINS: "JEE Main",
  OFFICIAL_ADVANCED_P1: "JEE Adv Paper 1",
  OFFICIAL_ADVANCED_P2: "JEE Adv Paper 2",
};

const MODE_BADGE_CLASS: Record<TestMode, string> = {
  CUSTOM_HYBRID: "bg-indigo-50 text-indigo-700 border-indigo-200",
  OFFICIAL_MAINS: "bg-blue-50 text-blue-700 border-blue-200",
  OFFICIAL_ADVANCED_P1: "bg-purple-50 text-purple-700 border-purple-200",
  OFFICIAL_ADVANCED_P2: "bg-violet-50 text-violet-700 border-violet-200",
};

export function DashboardClient() {
  const router = useRouter();

  const [health, setHealth] = useState<HealthData | null>(null);
  const [builtInTests, setBuiltInTests] = useState<BuiltInTest[]>([]);
  const [attempts, setAttempts] = useState<TestAttemptDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [mongoMissing, setMongoMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [launchingTestId, setLaunchingTestId] = useState<string | null>(null);
  const [candidateName, setCandidateName] = useState("JEE Aspirant");

  const fetchDashboardData = useCallback(async () => {
    const [healthRes, testsRes, attemptsRes] = await Promise.all([
      fetch("/api/health", { cache: "no-store" }),
      fetch("/api/tests", { cache: "no-store" }),
      fetch("/api/attempts", { cache: "no-store" }),
    ]);

    const healthJson = await healthRes.json();
    if (
      healthRes.status === 503 &&
      healthJson.code === "MONGODB_NOT_CONFIGURED"
    ) {
      return {
        mongoMissing: true as const,
        health: null,
        tests: [],
        attempts: [],
      };
    }

    if (!healthRes.ok) {
      throw new Error(healthJson.error || "Failed to connect to database.");
    }

    const testsJson = testsRes.ok ? await testsRes.json() : { tests: [] };
    const attemptsJson = attemptsRes.ok
      ? await attemptsRes.json()
      : { attempts: [] };

    return {
      mongoMissing: false as const,
      health: healthJson as HealthData,
      tests: (testsJson.tests ?? []) as BuiltInTest[],
      attempts: (attemptsJson.attempts ?? []) as TestAttemptDTO[],
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setMongoMissing(false);
    try {
      const result = await fetchDashboardData();
      if (result.mongoMissing) {
        setMongoMissing(true);
      } else {
        setHealth(result.health);
        setBuiltInTests(result.tests);
        setAttempts(result.attempts);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [fetchDashboardData]);

  useEffect(() => {
    let cancelled = false;
    fetchDashboardData()
      .then((result) => {
        if (cancelled) return;
        if (result.mongoMissing) {
          setMongoMissing(true);
        } else {
          setHealth(result.health);
          setBuiltInTests(result.tests);
          setAttempts(result.attempts);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to load data."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchDashboardData]);

  const handleAttendTest = async (testId: string) => {
    setLaunchingTestId(testId);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testId,
          candidateName: candidateName.trim() || "JEE Aspirant",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to start test.");
      }

      router.push(`/test/${data.attemptId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start test.");
      setLaunchingTestId(null);
    }
  };

  const handleDeleteAttempt = async (id: string) => {
    try {
      const res = await fetch(`/api/attempts/${id}`, { method: "DELETE" });
      if (res.ok) {
        setAttempts((prev) => prev.filter((a) => a._id !== id));
      }
    } catch {
      // Ignore transient errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Minimalist Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
              JEE
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                JEE PYQ Mock &amp; Concept Analyzer
              </h1>
              <p className="text-xs text-slate-500">
                Official NTA CBT Simulator &middot; Built-In PYQ Mock Tests
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {health && (
              <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 sm:flex">
                <Database className="h-3.5 w-3.5" />
                <span>
                  {health.totalQuestions} PYQs ({health.examCounts.MAINS} Main /{" "}
                  {health.examCounts.ADVANCED} Adv)
                </span>
              </div>
            )}
            <Link
              href="/import"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <FileUp className="h-3.5 w-3.5" />
              PYQ Bank &amp; Import
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {mongoMissing && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="space-y-2 text-sm">
                <h2 className="font-semibold">
                  MongoDB Atlas Connection Required
                </h2>
                <p>
                  Add your MongoDB Atlas connection string to{" "}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                    .env.local
                  </code>{" "}
                  and restart the server.
                </p>
                <button
                  onClick={loadDashboard}
                  className="mt-1 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
                >
                  Retry Connection
                </button>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Built-In Mock Tests Section */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
                <Layers className="h-3.5 w-3.5" />
                Pre-Built PYQ Mock Tests
              </div>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
                Select a Mock Test to Attend
              </h2>
              <p className="text-xs text-slate-500">
                All tests are pre-assembled with official NTA/IIT timing,
                marking schemes, and concept tags. Just click{" "}
                <strong>Attend Test</strong> to begin.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
              <User className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Candidate Name"
                aria-label="Candidate Name"
                className="w-40 text-xs font-medium text-slate-800 focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {builtInTests.map((test) => {
                const isLaunching = launchingTestId === test._id;
                return (
                  <div
                    key={test._id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                            MODE_BADGE_CLASS[test.mode]
                          }`}
                        >
                          {MODE_LABELS[test.mode]}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
                          <Clock className="h-3 w-3" />
                          {test.durationMinutes}:00
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-bold text-slate-900">
                        {test.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                        {test.description}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <div className="flex items-center gap-3 font-mono text-xs text-slate-600">
                        <span>
                          <strong className="text-slate-900">
                            {test.questionCount}
                          </strong>{" "}
                          Questions
                        </span>
                        <span>&middot;</span>
                        <span className="inline-flex items-center gap-1">
                          <Award className="h-3.5 w-3.5 text-slate-400" />
                          <strong className="text-slate-900">
                            {test.totalMarks}
                          </strong>{" "}
                          Marks
                        </span>
                        <span>&middot;</span>
                        <span>PCM</span>
                      </div>

                      <button
                        type="button"
                        disabled={mongoMissing || launchingTestId !== null}
                        onClick={() => handleAttendTest(test._id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isLaunching ? "Launching CBT..." : "Attend Test"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Test History & Concept Tracker */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Test History &amp; Concept Tracker
            </h2>
            <p className="text-xs text-slate-500">
              Review past mock test scores, resume active sessions, and inspect
              weak concepts.
            </p>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Loading test history from MongoDB Atlas...
            </div>
          ) : attempts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-10 text-center">
              <BookOpen className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No mock test attempts yet
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Click <strong>Attend Test</strong> on any built-in mock test
                above to start.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Mock Test</th>
                    <th className="px-3 py-2.5">Pattern</th>
                    <th className="px-3 py-2.5">Score</th>
                    <th className="px-3 py-2.5">Accuracy</th>
                    <th className="px-3 py-2.5">Top Weakest Concept</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.map((attempt) => {
                    const topWeak =
                      attempt.analytics?.topWeakestConcepts?.[0] ?? null;
                    const dateStr = new Date(
                      attempt.submittedAt ?? attempt.startedAt
                    ).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    });

                    return (
                      <tr key={attempt._id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          <div>{attempt.testSnapshot.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {attempt.candidateName}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {MODE_LABELS[attempt.testSnapshot.mode]}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs font-semibold text-slate-900">
                          {attempt.status === "SUBMITTED"
                            ? `${attempt.totalScore} / ${attempt.maxScore}`
                            : "In Progress"}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700">
                          {attempt.status === "SUBMITTED"
                            ? `${attempt.accuracy}%`
                            : "—"}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {topWeak ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-medium text-rose-700">
                              <Flame className="h-3 w-3" />
                              {topWeak.microConcept}
                            </span>
                          ) : attempt.status === "IN_PROGRESS" ? (
                            <span className="inline-flex items-center gap-1 text-amber-600">
                              <Clock className="h-3 w-3" />
                              Active Timer
                            </span>
                          ) : (
                            <span className="text-emerald-700">All Strong</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-500">
                          {dateStr}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {attempt.status === "SUBMITTED" ? (
                              <Link
                                href={`/analysis/${attempt._id}`}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                              >
                                View Report
                              </Link>
                            ) : (
                              <Link
                                href={`/test/${attempt._id}`}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                              >
                                Resume
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteAttempt(attempt._id)}
                              title="Delete attempt"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
