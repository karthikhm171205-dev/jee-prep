#!/usr/bin/env node
/**
 * Concurrent N-Student Load Test for JEE Prep CBT
 *
 * Usage:
 *   node scripts/load-test.mjs --students 25
 *   node scripts/load-test.mjs --students 50 --url http://localhost:3000
 */
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns";
import mongoose from "mongoose";

function parseArgs() {
  const args = process.argv.slice(2);
  let students = 25;
  let baseUrl = "http://localhost:3000";
  let cleanup = true;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--students" && args[i + 1]) {
      students = Math.max(1, Number(args[++i]) || 25);
    } else if (arg.startsWith("--students=")) {
      students = Math.max(1, Number(arg.split("=")[1]) || 25);
    } else if (arg === "--url" && args[i + 1]) {
      baseUrl = args[++i].replace(/\/+$/, "");
    } else if (arg.startsWith("--url=")) {
      baseUrl = arg.split("=")[1].replace(/\/+$/, "");
    } else if (arg === "--no-cleanup") {
      cleanup = false;
    }
  }
  return { students, baseUrl, cleanup };
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1
  );
  return Math.round(sorted[idx]);
}

async function timedFetch(url, options, stepName, metrics) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, options);
    const ms = performance.now() - t0;
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Non-JSON body
    }

    const bucket = metrics[stepName];
    bucket.latencies.push(ms);
    if (res.ok) {
      bucket.ok += 1;
    } else {
      bucket.fail += 1;
      if (bucket.errors.length < 3) {
        bucket.errors.push(`HTTP ${res.status}: ${json?.error || text.slice(0, 120)}`);
      }
    }
    return { ok: res.ok, status: res.status, headers: res.headers, json };
  } catch (err) {
    const ms = performance.now() - t0;
    const bucket = metrics[stepName];
    bucket.latencies.push(ms);
    bucket.fail += 1;
    if (bucket.errors.length < 3) {
      bucket.errors.push(err instanceof Error ? err.message : String(err));
    }
    return { ok: false, status: 0, headers: new Headers(), json: null };
  }
}

function extractSessionCookie(headers) {
  const raw = headers.get("set-cookie");
  if (!raw) return "";
  const match = raw.match(/jee_prep_session=([^;]+)/);
  return match ? `jee_prep_session=${match[1]}` : "";
}

async function runVirtualStudent(index, runTag, baseUrl, metrics) {
  const email = `loadtest_${runTag}_${index}@example.com`;
  let cookie = "";

  // 1. Register
  const reg = await timedFetch(
    `${baseUrl}/api/auth/register`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Load Student ${index}`,
        email,
        password: "Password123!",
        targetExam: index % 2 === 0 ? "MAINS" : "BOTH",
      }),
    },
    "1_register",
    metrics
  );
  if (!reg.ok) return null;
  cookie = extractSessionCookie(reg.headers);

  // 2. List 100 built-in tests
  const testsRes = await timedFetch(
    `${baseUrl}/api/tests`,
    {
      method: "GET",
      headers: { Cookie: cookie },
    },
    "2_list_tests",
    metrics
  );
  const tests = testsRes.json?.tests ?? [];
  if (!testsRes.ok || tests.length === 0) return { email, attemptId: null };

  const chosenTest = tests[index % tests.length];

  // 3. Start test
  const startRes = await timedFetch(
    `${baseUrl}/api/tests`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({ testId: chosenTest._id }),
    },
    "3_start_test",
    metrics
  );
  const attemptId = startRes.json?.attemptId;
  if (!startRes.ok || !attemptId) return { email, attemptId: null };

  // 4. Load CBT exam paper
  const loadExamRes = await timedFetch(
    `${baseUrl}/api/attempts/${attemptId}`,
    {
      method: "GET",
      headers: { Cookie: cookie },
    },
    "4_load_exam",
    metrics
  );
  const responses = loadExamRes.json?.responses ?? [];
  if (!loadExamRes.ok || responses.length === 0) return { email, attemptId };

  // Build 15 sample responses (mix of A, B, C, numerical)
  const sampleAnswers = responses.slice(0, 15).map((r, idx) => {
    const q = r.question;
    let selectedAnswer = "B";
    if (q?.questionType === "MULTIPLE_CHOICE") {
      selectedAnswer = ["A", "B"];
    } else if (q?.questionType === "NUMERICAL") {
      selectedAnswer = idx % 2 === 0 ? 4 : 10;
    } else {
      selectedAnswer = ["A", "B", "C", "D"][idx % 4];
    }
    return {
      questionId: r.questionId,
      selectedAnswer,
      ntaStatus: idx % 5 === 0 ? "ANSWERED_AND_MARKED" : "ANSWERED",
      timeSpentSeconds: 30 + (idx % 90),
    };
  });

  // 5. Auto-save answers
  await timedFetch(
    `${baseUrl}/api/attempts/${attemptId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({
        timeRemainingSeconds: 9500,
        responses: sampleAnswers,
      }),
    },
    "5_autosave",
    metrics
  );

  // 6. Submit test & compute analytics
  await timedFetch(
    `${baseUrl}/api/attempts/${attemptId}/submit`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({
        timeRemainingSeconds: 9400,
        responses: sampleAnswers,
      }),
    },
    "6_submit_eval",
    metrics
  );

  // 7. Load post-test analysis report
  await timedFetch(
    `${baseUrl}/api/attempts/${attemptId}`,
    {
      method: "GET",
      headers: { Cookie: cookie },
    },
    "7_load_analysis",
    metrics
  );

  // 8. Ask AI Doubt-Solving Tutor on question 1
  await timedFetch(
    `${baseUrl}/api/ai/tutor`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({
        attemptId,
        questionId: responses[0].questionId,
        messages: [{ role: "user", content: "Why was my answer wrong?" }],
      }),
    },
    "8_ai_tutor",
    metrics
  );

  return { email, attemptId };
}

async function connectForCleanup(uri) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await mongoose.connect(uri);
      return;
    } catch (err) {
      if (attempt === 1) {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
      }
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function cleanupLoadTestData(runTag) {
  loadEnvLocal();
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.warn("Skipping DB cleanup: MONGODB_URI not found.");
    return;
  }
  await connectForCleanup(uri);

  const usersCol = mongoose.connection.collection("users");
  const attemptsCol = mongoose.connection.collection("testattempts");
  const responsesCol = mongoose.connection.collection("questionresponses");

  const prefixRegex = `^loadtest_${runTag}_`;
  const testUsers = await usersCol
    .find({ email: { $regex: prefixRegex } }, { projection: { _id: 1 } })
    .toArray();
  const userIds = testUsers.map((u) => u._id);

  let deletedAttempts = 0;
  let deletedResponses = 0;

  if (userIds.length > 0) {
    const attempts = await attemptsCol
      .find({ userId: { $in: userIds } }, { projection: { _id: 1 } })
      .toArray();
    const attemptIds = attempts.map((a) => a._id);
    if (attemptIds.length > 0) {
      const rDel = await responsesCol.deleteMany({
        attemptId: { $in: attemptIds },
      });
      deletedResponses = rDel.deletedCount;
      const aDel = await attemptsCol.deleteMany({ _id: { $in: attemptIds } });
      deletedAttempts = aDel.deletedCount;
    }
    const uDel = await usersCol.deleteMany({ _id: { $in: userIds } });
    console.log(
      `\nCleanup: removed ${uDel.deletedCount} load-test users, ${deletedAttempts} attempts, ${deletedResponses} question responses.`
    );
  }

  await mongoose.disconnect();
}

async function main() {
  const { students, baseUrl, cleanup } = parseArgs();
  const runTag = Date.now();

  console.log(`\n=== JEE Prep CBT Load Test ===`);
  console.log(`Target URL : ${baseUrl}`);
  console.log(`Students N : ${students} concurrent virtual students`);

  // Warm-up check
  const warmStart = performance.now();
  const healthRes = await fetch(`${baseUrl}/api/health`);
  if (!healthRes.ok) {
    console.error(`Server health check failed with HTTP ${healthRes.status}`);
    process.exit(1);
  }
  const healthJson = await healthRes.json();
  console.log(
    `Warm-up OK : ${Math.round(performance.now() - warmStart)}ms (${healthJson.totalQuestions} PYQs ready)`
  );

  const stepNames = [
    "1_register",
    "2_list_tests",
    "3_start_test",
    "4_load_exam",
    "5_autosave",
    "6_submit_eval",
    "7_load_analysis",
    "8_ai_tutor",
  ];
  const metrics = {};
  for (const name of stepNames) {
    metrics[name] = { ok: 0, fail: 0, latencies: [], errors: [] };
  }

  const suiteStart = performance.now();
  await Promise.all(
    Array.from({ length: students }, (_, idx) =>
      runVirtualStudent(idx + 1, runTag, baseUrl, metrics)
    )
  );
  const totalElapsedMs = performance.now() - suiteStart;

  let totalOk = 0;
  let totalFail = 0;
  console.log("\nStep             |  OK | Fail | Min(ms) | Avg(ms) | P50(ms) | P95(ms) | Max(ms)");
  console.log("-----------------+-----+------+---------+---------+---------+---------+--------");

  for (const name of stepNames) {
    const m = metrics[name];
    totalOk += m.ok;
    totalFail += m.fail;
    const sorted = [...m.latencies].sort((a, b) => a - b);
    const min = sorted.length ? Math.round(sorted[0]) : 0;
    const max = sorted.length ? Math.round(sorted[sorted.length - 1]) : 0;
    const avg = sorted.length
      ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length)
      : 0;
    const p50 = percentile(sorted, 50);
    const p95 = percentile(sorted, 95);

    console.log(
      `${name.padEnd(16)} | ${String(m.ok).padStart(3)} | ${String(m.fail).padStart(4)} | ${String(min).padStart(7)} | ${String(avg).padStart(7)} | ${String(p50).padStart(7)} | ${String(p95).padStart(7)} | ${String(max).padStart(7)}`
    );
    if (m.errors.length > 0) {
      console.log(`  Errors: ${m.errors.join(" | ")}`);
    }
  }

  const totalReqs = totalOk + totalFail;
  const rps = Math.round((totalReqs / (totalElapsedMs / 1000)) * 10) / 10;
  console.log(`\nSummary: ${totalOk}/${totalReqs} requests succeeded (${totalFail} failed) in ${(totalElapsedMs / 1000).toFixed(2)}s (${rps} req/s).`);

  if (cleanup) {
    await cleanupLoadTestData(runTag);
  }

  if (totalFail > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Load test crashed:", err);
  process.exit(1);
});
