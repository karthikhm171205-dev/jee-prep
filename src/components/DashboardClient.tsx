"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  LogIn,
  LogOut,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import type { Subject, TestAttemptDTO, TestMode } from "@/types/jee";

interface SessionUserDTO {
  userId: string;
  name: string;
  email: string;
  avatarInitials: string;
  targetExam: "MAINS" | "ADVANCED" | "BOTH";
}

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

type CategoryFilter = "ALL" | "MAINS_ONLY" | "HYBRID_ADV" | "HYBRID" | "ADV";

const MODE_LABELS: Record<TestMode, string> = {
  CUSTOM_HYBRID: "Hybrid (Main + Adv)",
  OFFICIAL_MAINS: "JEE Main Only",
  OFFICIAL_ADVANCED_P1: "JEE Adv Paper 1",
  OFFICIAL_ADVANCED_P2: "JEE Adv Paper 2",
};

const MODE_BADGE_CLASS: Record<TestMode, string> = {
  CUSTOM_HYBRID: "bg-indigo-50 text-indigo-700 border-indigo-200",
  OFFICIAL_MAINS: "bg-blue-50 text-blue-700 border-blue-200",
  OFFICIAL_ADVANCED_P1: "bg-purple-50 text-purple-700 border-purple-200",
  OFFICIAL_ADVANCED_P2: "bg-violet-50 text-violet-700 border-violet-200",
};

const PAGE_SIZE = 20;

export function DashboardClient() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<SessionUserDTO | null>(null);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [builtInTests, setBuiltInTests] = useState<BuiltInTest[]>([]);
  const [attempts, setAttempts] = useState<TestAttemptDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [mongoMissing, setMongoMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [launchingTestId, setLaunchingTestId] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const fetchDashboardData = useCallback(async () => {
    const [meRes, healthRes, testsRes, attemptsRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/health", { cache: "no-store" }),
      fetch("/api/tests", { cache: "no-store" }),
      fetch("/api/attempts", { cache: "no-store" }),
    ]);

    const meJson = meRes.ok ? await meRes.json() : { user: null };
    const healthJson = await healthRes.json();
    if (
      healthRes.status === 503 &&
      healthJson.code === "MONGODB_NOT_CONFIGURED"
    ) {
      return {
        mongoMissing: true as const,
        user: (meJson.user ?? null) as SessionUserDTO | null,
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
      user: (meJson.user ?? null) as SessionUserDTO | null,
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
      setCurrentUser(result.user);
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
    return () => {
      setLaunchingTestId(null);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchDashboardData()
      .then((result) => {
        if (cancelled) return;
        setCurrentUser(result.user);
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

  const counts = useMemo(() => {
    const mainsOnly = builtInTests.filter(
      (t) => t.mode === "OFFICIAL_MAINS"
    ).length;
    const hybrid = builtInTests.filter(
      (t) => t.mode === "CUSTOM_HYBRID"
    ).length;
    const adv = builtInTests.filter(
      (t) =>
        t.mode === "OFFICIAL_ADVANCED_P1" || t.mode === "OFFICIAL_ADVANCED_P2"
    ).length;
    return {
      total: builtInTests.length,
      mainsOnly,
      hybridAdv: hybrid + adv,
      hybrid,
      adv,
    };
  }, [builtInTests]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return builtInTests.filter((t) => {
      if (categoryFilter === "MAINS_ONLY" && t.mode !== "OFFICIAL_MAINS") {
        return false;
      }
      if (categoryFilter === "HYBRID_ADV" && t.mode === "OFFICIAL_MAINS") {
        return false;
      }
      if (categoryFilter === "HYBRID" && t.mode !== "CUSTOM_HYBRID") {
        return false;
      }
      if (
        categoryFilter === "ADV" &&
        t.mode !== "OFFICIAL_ADVANCED_P1" &&
        t.mode !== "OFFICIAL_ADVANCED_P2"
      ) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [builtInTests, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTests.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTests = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTests.slice(start, start + PAGE_SIZE);
  }, [filteredTests, safePage]);

  const handleAttendTest = async (testId: string) => {
    if (!currentUser) {
      router.push("/login?next=/");
      return;
    }

    setLaunchingTestId(testId);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId }),
      });

      const data = await res.json();
      if (res.status === 401) {
        router.push("/login?next=/");
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Unable to start test.");
      }

      router.push(`/test/${data.attemptId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start test.");
      setLaunchingTestId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setAttempts([]);
    router.refresh();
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
    <div
      className="min-h-screen bg-slate-900 text-slate-900"
      style={{
        backgroundImage: "url('/images/iit-entrance.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      {/* Minimalist Top Bar */}
      <header className="border-b border-slate-200/80 bg-white/92 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">
              JEE
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                JEE PYQ Mock &amp; Concept Analyzer
              </h1>
              <p className="text-xs text-slate-500">
                Official NTA CBT Simulator &middot; {counts.total} Built-In
                Mock Tests
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {health && (
              <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 md:flex">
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

            {currentUser ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-1 pr-1.5 pl-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  {currentUser.avatarInitials}
                </span>
                <div className="text-left leading-tight">
                  <div className="text-xs font-semibold text-slate-900">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {currentUser.targetExam === "BOTH"
                      ? "Main + Adv"
                      : currentUser.targetExam === "MAINS"
                        ? "JEE Main"
                        : "JEE Adv"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="ml-1 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <LogOut className="h-3 w-3" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Motivating IIT Entrance Hero Strip */}
        <section className="rounded-2xl border border-white/40 bg-slate-950/45 px-6 py-5 text-white shadow-lg backdrop-blur-[2px]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/20 px-3 py-0.5 text-[11px] font-semibold tracking-wide text-amber-200 uppercase">
                Target IIT &middot; Daily PYQ Practice
              </div>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl">
                Step Through the Gates &mdash; Master JEE Main &amp; Advanced PYQs
              </h2>
              <p className="mt-1 text-xs text-slate-200">
                100 pre-built full-length mock tests with authentic NTA CBT interface and micro-concept diagnostics.
              </p>
            </div>
          </div>
        </section>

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
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-white/60 bg-white/85 p-4 shadow-sm backdrop-blur-xs">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
                <Layers className="h-3.5 w-3.5" />
                {counts.total} Pre-Built Mock Tests ({counts.mainsOnly} Mains
                Only + {counts.hybridAdv} Hybrid &amp; Advanced)
              </div>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
                Select a Mock Test to Attend
              </h2>
              <p className="text-xs text-slate-500">
                All tests are pre-assembled with official NTA/IIT timing,
                marking schemes, and concept tags. Click{" "}
                <strong>Attend Test</strong> to begin immediately.
              </p>
            </div>
          </div>

          {/* Filter Tabs & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: `All Tests (${counts.total})` },
                  {
                    id: "MAINS_ONLY",
                    label: `JEE Main Only (${counts.mainsOnly})`,
                  },
                  {
                    id: "HYBRID_ADV",
                    label: `Hybrid + Advanced (${counts.hybridAdv})`,
                  },
                  { id: "HYBRID", label: `Hybrid Mix (${counts.hybrid})` },
                  { id: "ADV", label: `JEE Advanced (${counts.adv})` },
                ] as Array<{ id: CategoryFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    categoryFilter === tab.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="test-search"
                name="testSearch"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search mock test #..."
                aria-label="Search mock tests"
                className="w-52 rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
                />
              ))}
            </div>
          ) : paginatedTests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
              No mock tests matched your search.
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {paginatedTests.map((test) => {
                  const isLaunching = launchingTestId === test._id;
                  return (
                    <div
                      key={test._id}
                      className="flex flex-col justify-between rounded-xl border border-white/70 bg-white/88 p-5 shadow-md backdrop-blur-xs transition hover:bg-white/95"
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

                        <h3 className="mt-2.5 text-sm font-bold text-slate-900 sm:text-base">
                          {test.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {test.description}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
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
                          {isLaunching
                            ? "Launching CBT..."
                            : currentUser
                              ? "Attend Test"
                              : "Sign In to Attend"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
                  <span className="text-slate-500">
                    Showing {(safePage - 1) * PAGE_SIZE + 1}&ndash;
                    {Math.min(safePage * PAGE_SIZE, filteredTests.length)} of{" "}
                    <strong className="text-slate-900">
                      {filteredTests.length}
                    </strong>{" "}
                    mock tests
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                      (page) => (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          className={`rounded px-2.5 py-1 font-mono font-semibold ${
                            page === safePage
                              ? "bg-slate-900 text-white"
                              : "border border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {page}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={safePage === totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* Test History & Concept Tracker */}
        <section className="rounded-xl border border-white/60 bg-white/90 p-6 shadow-lg backdrop-blur-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Test History &amp; Concept Tracker
            </h2>
            <p className="text-xs text-slate-500">
              {currentUser
                ? `Personal attempt history and weak-concept tracker for ${currentUser.name}.`
                : "Sign in or create an account to save your mock test attempts and track weak concepts."}
            </p>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Loading test history from MongoDB Atlas...
            </div>
          ) : !currentUser ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-10 text-center">
              <LogIn className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Sign in to view your personal test history
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Each student account has isolated mock test scores, timers, and
                concept analytics.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                <Link
                  href="/login"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Create Account
                </Link>
              </div>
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
