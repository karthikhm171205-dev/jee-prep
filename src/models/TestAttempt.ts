import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type {
  AnalyticsReportDTO,
  AnswerValue,
  NTAStatus,
  Subject,
  TelemetryCategory,
  TestMode,
} from "@/types/jee";

export interface IEmbeddedQuestionResponse {
  questionId: Types.ObjectId;
  orderIndex: number;
  subject: Subject;
  selectedAnswer: AnswerValue;
  ntaStatus: NTAStatus;
  timeSpentSeconds: number;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  marksAwarded: number;
  telemetryCategory: TelemetryCategory;
}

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
  responses?: IEmbeddedQuestionResponse[];
  analytics?: AnalyticsReportDTO;
  createdAt: Date;
  updatedAt: Date;
}

const EmbeddedQuestionResponseSchema = new Schema<IEmbeddedQuestionResponse>(
  {
    questionId: { type: Schema.Types.ObjectId, required: true },
    orderIndex: { type: Number, required: true },
    subject: {
      type: String,
      enum: ["PHYSICS", "CHEMISTRY", "MATHEMATICS"],
      required: true,
    },
    selectedAnswer: { type: Schema.Types.Mixed, default: null },
    ntaStatus: {
      type: String,
      enum: [
        "NOT_VISITED",
        "NOT_ANSWERED",
        "ANSWERED",
        "MARKED_FOR_REVIEW",
        "ANSWERED_AND_MARKED",
      ],
      default: "NOT_VISITED",
    },
    timeSpentSeconds: { type: Number, default: 0 },
    isCorrect: { type: Boolean, default: false },
    isPartiallyCorrect: { type: Boolean, default: false },
    marksAwarded: { type: Number, default: 0 },
    telemetryCategory: {
      type: String,
      enum: [
        "FAST_ACCURATE",
        "SLOW_ACCURATE",
        "RUSHED_WRONG",
        "OVERTIME_UNATTEMPTED",
        "NORMAL_WRONG",
        "NORMAL_UNATTEMPTED",
      ],
      default: "NORMAL_UNATTEMPTED",
    },
  },
  { _id: false }
);

const TestAttemptSchema = new Schema<ITestAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    candidateName: { type: String, required: true, default: "JEE Aspirant" },
    testId: {
      type: Schema.Types.ObjectId,
      ref: "Test",
      required: true,
      index: true,
    },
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
    responses: { type: [EmbeddedQuestionResponseSchema], default: undefined },
    analytics: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

TestAttemptSchema.index({ createdAt: -1 });
TestAttemptSchema.index({ userId: 1, createdAt: -1 });

export const TestAttemptModel: Model<ITestAttempt> =
  mongoose.models.TestAttempt ||
  mongoose.model<ITestAttempt>("TestAttempt", TestAttemptSchema);
