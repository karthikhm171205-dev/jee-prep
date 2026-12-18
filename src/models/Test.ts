import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { Subject, TestMode } from "@/types/jee";

export interface ITest extends Document {
  title: string;
  description?: string;
  presetKey?: string;
  isBuiltIn: boolean;
  mode: TestMode;
  durationMinutes: number;
  subjects: Subject[];
  difficultyRatio: {
    mainsPercent: number;
    advancedPercent: number;
  };
  chapters: string[];
  questionIds: Types.ObjectId[];
  totalMarks: number;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TestSchema = new Schema<ITest>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    presetKey: { type: String, unique: true, sparse: true },
    isBuiltIn: { type: Boolean, default: false, index: true },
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
    durationMinutes: { type: Number, required: true, default: 180 },
    subjects: {
      type: [String],
      enum: ["PHYSICS", "CHEMISTRY", "MATHEMATICS"],
      required: true,
    },
    difficultyRatio: {
      mainsPercent: { type: Number, default: 70 },
      advancedPercent: { type: Number, default: 30 },
    },
    chapters: { type: [String], default: [] },
    questionIds: [{ type: Schema.Types.ObjectId, ref: "Question", required: true }],
    totalMarks: { type: Number, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export const TestModel: Model<ITest> =
  mongoose.models.Test || mongoose.model<ITest>("Test", TestSchema);
