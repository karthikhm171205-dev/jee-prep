import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AnalyticsReportDTO, Subject, TestMode } from "@/types/jee";

export interface ITestAttempt extends Document {
  userId?: Types.ObjectId;
  candidateName: string;
  testId: Types.ObjectId;
  testSnapshot: {
    title: string;
    mode: TestMode;
    durationMinutes: number;
    totalMarks: number;
    subjects: Subject[];
  };
  status: "IN_PROGRESS" | "SUBMITTED";
  startedAt: Date;
  submittedAt?: Date;
  timeRemainingSeconds: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  attemptRate: number;
  analytics?: AnalyticsReportDTO;
  createdAt: Date;
  updatedAt: Date;
}

const TestAttemptSchema = new Schema<ITestAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    candidateName: { type: String, required: true, default: "JEE Aspirant" },
    testId: { type: Schema.Types.ObjectId, ref: "Test", required: true, index: true },
    testSnapshot: {
      title: { type: String, required: true },
      mode: {
        type: String,
        enum: [
          "CUSTOM_HYBRID",
          "OFFICIAL_MAINS",
          "OFFICIAL_ADVANCED_P1",
          "OFFICIAL_ADVANCED_P2",
        ],
        required: true,
      },
      durationMinutes: { type: Number, required: true },
      totalMarks: { type: Number, required: true },
      subjects: {
        type: [String],
        enum: ["PHYSICS", "CHEMISTRY", "MATHEMATICS"],
        required: true,
      },
    },
    status: {
      type: String,
      enum: ["IN_PROGRESS", "SUBMITTED"],
      default: "IN_PROGRESS",
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date },
    timeRemainingSeconds: { type: Number, required: true },
    totalScore: { type: Number, default: 0 },
    maxScore: { type: Number, required: true },
    percentage: { type: Number, default: 0 },
    accuracy: { type: Number, default: 0 },
    attemptRate: { type: Number, default: 0 },
    analytics: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

TestAttemptSchema.index({ createdAt: -1 });
TestAttemptSchema.index({ userId: 1, createdAt: -1 });

export const TestAttemptModel: Model<ITestAttempt> =
  mongoose.models.TestAttempt ||
  mongoose.model<ITestAttempt>("TestAttempt", TestAttemptSchema);
