#!/usr/bin/env node
/**
 * Bulk PYQ JSON import script for MongoDB Atlas.
 * Usage:
 *   node scripts/import-pyqs.mjs path/to/pyqs.json
 * Requires MONGODB_URI in environment or .env.local
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const fileArg = process.argv[2];
if (!fileArg) {
  console.error("Usage: node scripts/import-pyqs.mjs <path-to-json-file>");
  process.exit(1);
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Error: MONGODB_URI not found in environment or .env.local");
  process.exit(1);
}

const resolved = path.resolve(process.cwd(), fileArg);
if (!fs.existsSync(resolved)) {
  console.error(`File not found: ${resolved}`);
  process.exit(1);
}

const rawData = JSON.parse(fs.readFileSync(resolved, "utf8"));
const questions = Array.isArray(rawData) ? rawData : rawData.questions;
if (!Array.isArray(questions) || questions.length === 0) {
  console.error("JSON file must contain an array of questions (or { questions: [...] }).");
  process.exit(1);
}

const QuestionSchema = new mongoose.Schema(
  {
    examType: { type: String, enum: ["MAINS", "ADVANCED"], required: true },
    year: { type: Number, required: true },
    shift: String,
    questionType: {
      type: String,
      enum: ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "NUMERICAL"],
      required: true,
    },
    subject: {
      type: String,
      enum: ["PHYSICS", "CHEMISTRY", "MATHEMATICS"],
      required: true,
    },
    chapter: { type: String, required: true },
    microConcept: { type: String, required: true },
    questionText: { type: String, required: true },
    imageUrl: String,
    options: [{ id: String, text: String, imageUrl: String }],
    correctAnswer: { type: mongoose.Schema.Types.Mixed, required: true },
    marksPositive: { type: Number, default: 4 },
    marksNegative: { type: Number, default: 1 },
    partialMarking: { type: Boolean, default: false },
    solution: { type: String, required: true },
    difficulty: { type: String, enum: ["EASY", "MEDIUM", "HARD"], default: "MEDIUM" },
    paperSection: String,
  },
  { timestamps: true }
);

const Question =
  mongoose.models.Question || mongoose.model("Question", QuestionSchema);

try {
  await mongoose.connect(uri);
  const result = await Question.insertMany(questions, { ordered: false });
  console.log(`Successfully imported ${result.length} PYQs into MongoDB Atlas.`);
} catch (err) {
  console.error("Import error:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
