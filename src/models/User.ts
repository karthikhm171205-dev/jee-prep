import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  avatarInitials: string;
  targetExam: "MAINS" | "ADVANCED" | "BOTH";
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, default: "JEE Aspirant" },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, select: false },
    avatarInitials: { type: String, default: "JA" },
    targetExam: {
      type: String,
      enum: ["MAINS", "ADVANCED", "BOTH"],
      default: "BOTH",
    },
  },
  { timestamps: true }
);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
