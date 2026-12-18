import mongoose, { Schema, type Document, type Model } from "mongoose";
import type {
  Difficulty,
  ExamType,
  QuestionOption,
  QuestionType,
  Subject,
} from "@/types/jee";

export interface IQuestion extends Document {
  examType: ExamType;
  year: number;
  shift?: string;
  questionType: QuestionType;
  subject: Subject;
  chapter: string;
  microConcept: string;
  questionText: string;
  imageUrl?: string;
  options: QuestionOption[];
  correctAnswer: string | string[] | number;
  marksPositive: number;
  marksNegative: number;
  partialMarking: boolean;
  solution: string;
  difficulty: Difficulty;
  paperSection?: string;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionOptionSchema = new Schema<QuestionOption>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    imageUrl: { type: String },
  },
  { _id: false }
);

const QuestionSchema = new Schema<IQuestion>(
  {
    examType: {
      type: String,
      enum: ["MAINS", "ADVANCED"],
      required: true,
      index: true,
    },
    year: { type: Number, required: true, index: true },
    shift: { type: String, trim: true },
    questionType: {
      type: String,
      enum: ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "NUMERICAL"],
      required: true,
      index: true,
    },
    subject: {
      type: String,
      enum: ["PHYSICS", "CHEMISTRY", "MATHEMATICS"],
      required: true,
      index: true,
    },
    chapter: { type: String, required: true, trim: true, index: true },
    microConcept: { type: String, required: true, trim: true, index: true },
    questionText: { type: String, required: true },
    imageUrl: { type: String },
    options: { type: [QuestionOptionSchema], default: [] },
    correctAnswer: { type: Schema.Types.Mixed, required: true },
    marksPositive: { type: Number, required: true, default: 4 },
    marksNegative: { type: Number, required: true, default: 1 },
    partialMarking: { type: Boolean, required: true, default: false },
    solution: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["EASY", "MEDIUM", "HARD"],
      default: "MEDIUM",
    },
    paperSection: { type: String, trim: true },
  },
  { timestamps: true }
);

QuestionSchema.index({ subject: 1, examType: 1, chapter: 1 });

export const QuestionModel: Model<IQuestion> =
  mongoose.models.Question ||
  mongoose.model<IQuestion>("Question", QuestionSchema);
