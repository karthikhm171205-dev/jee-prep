"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  FileUp,
  Flame,
  Layers,
  Play,
  Sliders,
  Trash2,
} from "lucide-react";
import type { Subject, TestAttemptDTO, TestMode } from "@/types/jee";

interface ChapterMeta {
  subject: Subject;
  chapter: string;
  count: number;
  mainsCount: number;
  advancedCount: number;
}

interface HealthData {
  connected: boolean;
  totalQuestions: number;
  subjectCounts: Record<Subject, number>;
  examCounts: { MAINS: number; ADVANCED: number };
  chapters: ChapterMeta[];
}

const ALL_SUBJECTS: Subject[] = ["PHYSICS", "CHEMISTRY", "MATHEMATICS"];

const SUBJECT_LABELS: Record<Subject, string> = {
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",
  MATHEMATICS: "Mathematics",
};

const MODE_LABELS: Record<TestMode, string> = {
  CUSTOM_HYBRID: "Hybrid Mix",
  OFFICIAL_MAINS: "JEE Main",
  OFFICIAL_ADVANCED_P1: "JEE Adv Paper 1",
  OFFICIAL_ADVANCED_P2: "JEE Adv Paper 2",
};

export function DashboardClient() {
  const router = useRouter();

  const [health, setHealth] = useState<HealthData | null>(null);
  const [attempts, setAttempts] = useState<TestAttemptDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [mongoMissing, setMongoMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [launchingMode, setLaunchingMode] = useState<string | null>(null);

  // Custom Hybrid Test Builder state
  const [candidateName, setCandidateName] = useState("JEE Aspirant");
  const [selectedSubjects, setSelectedSubjects] = useState<Subject[]>([
    "PHYSICS",
    "CHEMISTRY",
    "MATHEMATICS",
  ]);
  const [mainsPercent, setMainsPercent] = useState<number>(70);
  const [syllabusMode, setSyllabusMode] = useState<"FULL" | "CHAPTERS">("FULL");
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(30);
  const [durationMinutes, setDurationMinutes] = useState<number>(180);

  const fetchDashboardData = useCallback(async () => {
    const [healthRes, attemptsRes] = await Promise.all([
      fetch("/api/health", { cache: "no-store" }),
      fetch("/api/attempts", { cache: "no-store" }),
    ]);

    const healthJson = await healthRes.json();
    if (
      healthRes.status === 503 &&
      healthJson.code === "MONGODB_NOT_CONFIGURED"
    ) {
      return { mongoMissing: true as const, health: null, attempts: [] };
    }

    if (!healthRes.ok) {
      throw new Error(healthJson.error || "Failed to connect to database.");
    }

    let loadedAttempts: TestAttemptDTO[] = [];
    if (attemptsRes.ok) {
      const attemptsJson = await attemptsRes.json();
      loadedAttempts = attemptsJson.attempts ?? [];
    }

    return {
      mongoMissing: false as const,
      health: healthJson as HealthData,
      attempts: loadedAttempts,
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

  const filteredChapters = useMemo(() => {
    if (!health) return [];
    return health.chapters.filter((c) => selectedSubjects.includes(c.subject));
  }, [health, selectedSubjects]);

  const toggleSubject = (subj: Subject) => {
    setSelectedSubjects((prev) => {
      if (prev.includes(subj)) {
        if (prev.length === 1) return prev; // Keep at least 1 subject
        return prev.filter((s) => s !== subj);
      }
      return [...prev, subj];
    });
  };

  const toggleChapter = (chapter: string) => {
    setSelectedChapters((prev) =>
      prev.includes(chapter)
        ? prev.filter((c) => c !== chapter)
        : [...prev, chapter]
    );
  };

  const handleLaunchTest = async (
    mode: TestMode,
    overrideConfig?: {
      subjects?: Subject[];
      mainsPercent?: number;
      chapters?: string[];
      questionCount?: number;
      durationMinutes?: number;
    }
  ) => {
    setLaunchingMode(mode);
    setErrorMsg(null);

    try {
      const payload = {
        mode,
        candidateName: candidateName.trim() || "JEE Aspirant",
        subjects: overrideConfig?.subjects ?? selectedSubjects,
        mainsPercent: overrideConfig?.mainsPercent ?? mainsPercent,
        advancedPercent: 100 - (overrideConfig?.mainsPercent ?? mainsPercent),
        chapters:
          overrideConfig?.chapters ??
          (syllabusMode === "CHAPTERS" ? selectedChapters : []),
        questionCount: overrideConfig?.questionCount ?? questionCount,
        durationMinutes: overrideConfig?.durationMinutes ?? durationMinutes,
      };

      const res = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to create test.");
      }

      router.push(`/test/${data.attemptId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start test.");
      setLaunchingMode(null);
    }
  };

  const handleDeleteAttempt = async (id: string) => {
    try {
      const res = await fetch(`/api/attempts/${id}`, { method: "DELETE" });
      if (res.ok) {
        setAttempts((prev) => prev.filter((a) => a._id !== id));
      }
    } catch {
      // Ignore transient delete errors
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
                Authentic NTA CBT Simulator &middot; Mains &amp; Advanced PYQs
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
                  as{" "}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                    MONGODB_URI=mongodb+srv://...
                  </code>{" "}
                  and restart the server. Once connected, the 30 JEE Main &amp;
                  Advanced PYQs will auto-seed automatically.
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

        {/* Track 1 & Track 2 */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Track 1: Custom Hybrid Mock Test */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                  <Sliders className="h-3.5 w-3.5" />
                  Track 1 &middot; Custom Hybrid Builder
                </div>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Custom Hybrid Mock Test (Mains + Advanced Mix)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Combine JEE Main &amp; Advanced PYQs with dynamic per-question
                  NTA/IIT marking rules.
                </p>
              </div>
            </div>

            <div className="space-y-5">
              {/* Candidate Name */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Candidate Name (NTA Header)
                  </label>
                  <input
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Duration (Minutes)
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={30}>30 mins (Sprint)</option>
                    <option value={60}>60 mins (1 Hour)</option>
                    <option value={120}>120 mins (2 Hours)</option>
                    <option value={180}>180 mins (3 Hours Official)</option>
                  </select>
                </div>
              </div>

              {/* Subject Multi-Select */}
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-700">
                  Subjects Included
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {ALL_SUBJECTS.map((subj) => {
                    const active = selectedSubjects.includes(subj);
                    const count = health?.subjectCounts[subj] ?? 0;
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => toggleSubject(subj)}
                        className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition ${
                          active
                            ? "border-blue-600 bg-blue-50/70 text-blue-950"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-sm font-medium">
                            {SUBJECT_LABELS[subj]}
                          </span>
                          {active && (
                            <CheckCircle2 className="h-4 w-4 text-blue-600" />
                          )}
                        </div>
                        <span className="mt-0.5 text-[11px] text-slate-500">
                          {count} PYQs
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty Ratio Slider */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs font-medium">
                  <span className="text-blue-700">
                    JEE Main PYQs: {mainsPercent}%
                  </span>
                  <span className="text-purple-700">
                    JEE Advanced PYQs: {100 - mainsPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={mainsPercent}
                  onChange={(e) => setMainsPercent(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-blue-600"
                />
                <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                  <span>100% Advanced</span>
                  <span>70% Main / 30% Adv</span>
                  <span>100% Main</span>
                </div>
              </div>

              {/* Syllabus Mode & Question Count */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Syllabus Mode
                  </label>
                  <div className="grid grid-cols-2 rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setSyllabusMode("FULL")}
                      className={`rounded-md py-1.5 text-xs font-medium transition ${
                        syllabusMode === "FULL"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Full Syllabus
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyllabusMode("CHAPTERS")}
                      className={`rounded-md py-1.5 text-xs font-medium transition ${
                        syllabusMode === "CHAPTERS"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Specific Chapters
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Target Question Count
                  </label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={9}>9 Questions (Quick Mix)</option>
                    <option value={15}>15 Questions</option>
                    <option value={30}>30 Questions (Full Seed Bank)</option>
                    <option value={75}>75 Questions (If Imported)</option>
                  </select>
                </div>
              </div>

              {syllabusMode === "CHAPTERS" && (
                <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">
                      Select Chapters ({selectedChapters.length} selected)
                    </span>
                    {selectedChapters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedChapters([])}
                        className="text-blue-600 hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {filteredChapters.map((item) => {
                      const checked = selectedChapters.includes(item.chapter);
                      return (
                        <label
                          key={`${item.subject}-${item.chapter}`}
                          className="flex cursor-pointer items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleChapter(item.chapter)}
                              className="accent-blue-600"
                            />
                            <span className="truncate font-medium text-slate-800">
                              {item.chapter}
                            </span>
                          </span>
                          <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                            {item.subject.slice(0, 3)} &middot; {item.count}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={
                  loading ||
                  mongoMissing ||
                  launchingMode !== null ||
                  (syllabusMode === "CHAPTERS" && selectedChapters.length === 0)
                }
                onClick={() => handleLaunchTest("CUSTOM_HYBRID")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {launchingMode === "CUSTOM_HYBRID"
                  ? "Assembling Hybrid CBT..."
                  : "Launch Custom Hybrid Mock Test"}
              </button>
            </div>
          </div>

          {/* Track 2: Official Pattern Full-Length Tests */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <Layers className="h-3.5 w-3.5" />
                Track 2 &middot; Official NTA / IIT Patterns
              </div>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">
                Official Full-Length Presets
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                3-hour strict exam clock (`180:00`), exact section rules, and
                official marking schemes.
              </p>

              <div className="mt-5 space-y-3.5">
                {/* JEE Main Card */}
                <div className="rounded-lg border border-slate-200 p-4 transition hover:border-blue-300">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        JEE Main Full Mock (B.E./B.Tech)
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        300 Marks Pattern &middot; 20 MCQ (+4/-1) + 5 Numerical
                        (+4/-1) per subject
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                      180:00
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Available pool: {health?.examCounts.MAINS ?? 0} Mains PYQs
                    </span>
                    <button
                      type="button"
                      disabled={loading || mongoMissing || launchingMode !== null}
                      onClick={() =>
                        handleLaunchTest("OFFICIAL_MAINS", {
                          subjects: ALL_SUBJECTS,
                          mainsPercent: 100,
                          chapters: [],
                          durationMinutes: 180,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {launchingMode === "OFFICIAL_MAINS"
                        ? "Starting..."
                        : "Start Mains"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* JEE Advanced Paper 1 */}
                <div className="rounded-lg border border-slate-200 p-4 transition hover:border-purple-300">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        JEE Advanced &mdash; Paper 1
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Single (+3/-1) &middot; Multiple (+4/+3/+2/+1/-2) &middot;
                        Numerical (+4/0)
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                      180:00
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Available pool: {health?.examCounts.ADVANCED ?? 0} Adv PYQs
                    </span>
                    <button
                      type="button"
                      disabled={loading || mongoMissing || launchingMode !== null}
                      onClick={() =>
                        handleLaunchTest("OFFICIAL_ADVANCED_P1", {
                          subjects: ALL_SUBJECTS,
                          mainsPercent: 0,
                          chapters: [],
                          durationMinutes: 180,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                    >
                      {launchingMode === "OFFICIAL_ADVANCED_P1"
                        ? "Starting..."
                        : "Start Paper 1"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* JEE Advanced Paper 2 */}
                <div className="rounded-lg border border-slate-200 p-4 transition hover:border-purple-300">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        JEE Advanced &mdash; Paper 2
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Single (+3/-1) &middot; Partial Multi-Correct &middot;
                        Non-Negative Integer
                      </p>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                      180:00
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Available pool: {health?.examCounts.ADVANCED ?? 0} Adv PYQs
                    </span>
                    <button
                      type="button"
                      disabled={loading || mongoMissing || launchingMode !== null}
                      onClick={() =>
                        handleLaunchTest("OFFICIAL_ADVANCED_P2", {
                          subjects: ALL_SUBJECTS,
                          mainsPercent: 0,
                          chapters: [],
                          durationMinutes: 180,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                    >
                      {launchingMode === "OFFICIAL_ADVANCED_P2"
                        ? "Starting..."
                        : "Start Paper 2"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Test History & Concept Tracker */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Test History &amp; Concept Tracker
              </h2>
              <p className="text-xs text-slate-500">
                Review scores, resume paused sessions, and jump directly to
                weak-concept diagnostics.
              </p>
            </div>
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
                Launch a Custom Hybrid or Official Pattern test above to start
                tracking concept accuracy.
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
