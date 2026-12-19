import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AnswerValue, NTAStatus, Subject, TelemetryCategory } from "@/types/jee";

export interface IQuestionResponse extends Document {
  attemptId: Types.ObjectId;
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
  createdAt: Date;
  updatedAt: Date;
}

const QuestionResponseSchema = new Schema<IQuestionResponse>(
  {
    attemptId: {
      type: Schema.Types.ObjectId,
      ref: "TestAttempt",
      required: true,
      index: true,
    },
    questionId: {
      type: Schema.Types.ObjectId,
      ref: "Question",
      required: true,
    },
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
  { timestamps: true }
);

QuestionResponseSchema.index({ attemptId: 1, orderIndex: 1 }, { unique: true });
QuestionResponseSchema.index({ attemptId: 1, questionId: 1 });

export const QuestionResponseModel: Model<IQuestionResponse> =
  mongoose.models.QuestionResponse ||
  mongoose.model<IQuestionResponse>("QuestionResponse", QuestionResponseSchema);
