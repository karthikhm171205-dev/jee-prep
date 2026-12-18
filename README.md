# JEE Prep CBT — NTA Mock Test & PYQ Concept Analyzer

A full-stack Next.js (App Router) + MongoDB Atlas application dedicated exclusively to **JEE Main** and **JEE Advanced** mock tests using Previous Year Questions (PYQs), featuring an authentic NTA Computer-Based Test (CBT) simulator and a post-test Weak Concept Analyzer.

## Key Features

- **Minimalist Dashboard (No Ads or Clutter):**
  - **Track 1 — Custom Hybrid Mock Test:** Choose subjects (Physics, Chemistry, Mathematics), adjust the Mains vs. Advanced PYQ ratio slider (e.g., 70% Main / 30% Advanced), pick Full Syllabus or Specific Chapters, and configure test duration.
  - **Track 2 — Official Pattern Full-Length Presets:** JEE Main (3 Hours, 300-mark pattern) and JEE Advanced Paper 1 & Paper 2 (3 Hours each).
  - **Test History & Concept Tracker:** Past attempts table with scores, accuracy, weakest concept badge, resume support, and quick report links.
- **Exact NTA CBT Exam Interface (`/test/[attemptId]`):**
  - Live `180:00` countdown timer with auto-submit at `00:00`.
  - Seamless Subject Tabs (`Physics`, `Chemistry`, `Mathematics`).
  - 75% Left Question Panel with KaTeX math/chemistry rendering, SVG/diagram support, virtual numeric keypad, and `Save & Next`, `Clear Response`, `Mark for Review & Next` controls (PYQ Year/Shift tags remain hidden during the test).
  - 25% Right Question Palette with official NTA color/shape codes (Grey: Not Visited, Red: Not Answered, Green: Answered, Purple: Marked for Review, Purple + Green Dot: Answered & Marked for Review — evaluated).
  - `localStorage` auto-save backup + MongoDB sync so browser refreshes preserve answers, statuses, per-question timers, and remaining countdown.
- **Authentic JEE Marking Engine (`src/lib/scoring.ts`):**
  - **JEE Main:** Section A MCQs (`+4 / -1 / 0`) and Section B Numericals (`+4 / -1 / 0`, nearest-integer rounding).
  - **JEE Advanced & Hybrid:** Single Correct (`+3 / -1`), Multiple Correct with partial marking (`+4` all correct, `+3` 3/4, `+2` 2/4, `+1` 1/4, `-2` if any wrong option chosen, `0` unattempted), and Non-Negative Numerical (`+4 / 0`).
- **Deep Performance & Weak Concept Analyzer (`/analysis/[attemptId]`):**
  - Scorecard & Accuracy KPIs, Subject-wise & Mains vs. Advanced comparison charts (Recharts).
  - **Weak Concept Detector:** Aggregates `Subject -> Chapter -> Micro-Concept` and ranks the Top 5 Weakest Concepts by negative-mark losses, accuracy deficits, and overtime time sinks.
  - **Time-Management Telemetry:** Categorizes attempts into *Fast & Accurate*, *Slow & Accurate*, *Rushed & Wrong*, and *Overtime & Unattempted*.
  - **Filterable Question Review:** Filter by Subject, Status, Exam Tag (Mains vs. Advanced), Chapter, and Micro-Concept, with step-by-step LaTeX solutions.
- **Pre-Seeded 30 High-Yield PYQs + Bulk JSON Import:**
  - Auto-seeds 30 PYQs (10 Physics, 10 Chemistry, 10 Mathematics) into MongoDB Atlas on first `/api/health` check.
  - Bulk import additional PYQs via `/import` UI, `POST /api/questions/import`, or `node scripts/import-pyqs.mjs <file.json>`.

## Getting Started

1. **Configure MongoDB Atlas:**
   Copy `.env.example` to `.env.local` and set your MongoDB Atlas connection string:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/jee-prep?retryWrites=true&w=majority
   ```
2. **Install & Run:**
   ```bash
   npm install
   npm run dev
   ```
3. **Verify Tests & Production Build:**
   ```bash
   npm test
   npm run lint
   npm run build
   ```
