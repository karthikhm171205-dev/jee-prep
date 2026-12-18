"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, FileUp, Upload } from "lucide-react";
import { MathText } from "@/components/MathText";
import type { ExamType, QuestionDTO, Subject } from "@/types/jee";

const SAMPLE_JSON = `[
  {
    "examType": "MAINS",
    "year": 2024,
    "shift": "27 Jan Shift 1",
    "questionType": "SINGLE_CHOICE",
    "subject": "PHYSICS",
    "chapter": "Kinematics",
    "microConcept": "Relative Velocity in 2D",
    "questionText": "A particle moves with velocity $\\\\vec{v} = (3\\\\hat{i} + 4\\\\hat{j})\\\\,\\\\text{m/s}$. Its speed is:",
    "options": [
      { "id": "A", "text": "$3\\\\,\\\\text{m/s}$" },
      { "id": "B", "text": "$4\\\\,\\\\text{m/s}$" },
      { "id": "C", "text": "$5\\\\,\\\\text{m/s}$" },
      { "id": "D", "text": "$7\\\\,\\\\text{m/s}$" }
    ],
    "correctAnswer": "C",
    "marksPositive": 4,
    "marksNegative": 1,
    "partialMarking": false,
    "solution": "$|\\\\vec{v}| = \\\\sqrt{3^2 + 4^2} = 5\\\\,\\\\text{m/s}$.",
    "difficulty": "EASY"
  }
]`;

export default function ImportPyqsPage() {
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<"ALL" | Subject>("ALL");
  const [examFilter, setExamFilter] = useState<"ALL" | ExamType>("ALL");
  const [jsonText, setJsonText] = useState("");
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadQuestions = useCallback(async () => {
    const params = new URLSearchParams();
    if (subjectFilter !== "ALL") params.set("subject", subjectFilter);
    if (examFilter !== "ALL") params.set("examType", examFilter);

    try {
      const res = await fetch(`/api/questions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions ?? []);
      }
    } catch {
      // Ignore
    }
  }, [subjectFilter, examFilter]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (subjectFilter !== "ALL") params.set("subject", subjectFilter);
    if (examFilter !== "ALL") params.set("examType", examFilter);

    fetch(`/api/questions?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setQuestions(data.questions ?? []);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [subjectFilter, examFilter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setJsonText(text);
  };

  const handleImport = async () => {
    setImporting(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const parsed = JSON.parse(jsonText);
      const res = await fetch("/api/questions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }
      setStatusMsg(
        `Imported ${data.insertedCount} PYQs successfully${
          data.rejectedCount ? ` (${data.rejectedCount} rejected)` : ""
        }.`
      );
      setJsonText("");
      await loadQuestions();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid JSON payload.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <h1 className="text-base font-semibold">
              PYQ Bank &amp; Bulk JSON Import
            </h1>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Showing {questions.length} PYQs
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Bulk Import Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <FileUp className="h-4 w-4 text-blue-600" />
                Bulk Import PYQ Dataset (JSON)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload a `.json` file or paste an array of PYQs with{" "}
                <code>Subject &rarr; Chapter &rarr; Micro-Concept</code> tags.
                You can also run{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5">
                  node scripts/import-pyqs.mjs file.json
                </code>
                .
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setJsonText(SAMPLE_JSON)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Load Sample JSON
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100">
                <Upload className="h-3.5 w-3.5" />
                Choose JSON File
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={7}
            placeholder="Paste JSON array of PYQs here..."
            className="mt-4 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          />

          {statusMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={!jsonText.trim() || importing}
              onClick={handleImport}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {importing ? "Importing to Atlas..." : "Import Questions"}
            </button>
          </div>
        </section>

        {/* PYQ Bank Explorer */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Seeded &amp; Imported PYQs</h2>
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
                value={examFilter}
                onChange={(e) =>
                  setExamFilter(e.target.value as "ALL" | ExamType)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">Mains + Advanced</option>
                <option value="MAINS">JEE Main Only</option>
                <option value="ADVANCED">JEE Advanced Only</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div
                key={q._id}
                className="rounded-lg border border-slate-200 p-4 text-sm"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-500">
                    #{idx + 1}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-semibold ${
                      q.examType === "MAINS"
                        ? "bg-blue-50 text-blue-700"
                        : "bg-purple-50 text-purple-700"
                    }`}
                  >
                    JEE {q.examType === "MAINS" ? "Main" : "Adv"} {q.year}
                    {q.shift ? ` (${q.shift})` : ""}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                    {q.subject}
                  </span>
                  <span className="text-slate-600">
                    {q.chapter} &rarr; <strong>{q.microConcept}</strong>
                  </span>
                  <span className="ml-auto font-mono text-slate-500">
                    +{q.marksPositive} / -{q.marksNegative}
                    {q.partialMarking ? " (Partial)" : ""}
                  </span>
                </div>
                <div className="text-slate-800">
                  <MathText text={q.questionText} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
