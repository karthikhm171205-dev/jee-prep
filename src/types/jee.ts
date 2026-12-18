export type ExamType = "MAINS" | "ADVANCED";

export type QuestionType = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "NUMERICAL";

export type Subject = "PHYSICS" | "CHEMISTRY" | "MATHEMATICS";

export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export type NTAStatus =
  | "NOT_VISITED"
  | "NOT_ANSWERED"
  | "ANSWERED"
  | "MARKED_FOR_REVIEW"
  | "ANSWERED_AND_MARKED";

export type TestMode =
  | "CUSTOM_HYBRID"
  | "OFFICIAL_MAINS"
  | "OFFICIAL_ADVANCED_P1"
  | "OFFICIAL_ADVANCED_P2";

export type TelemetryCategory =
  | "FAST_ACCURATE"
  | "SLOW_ACCURATE"
  | "RUSHED_WRONG"
  | "OVERTIME_UNATTEMPTED"
  | "NORMAL_WRONG"
  | "NORMAL_UNATTEMPTED";

export interface QuestionOption {
  id: string; // "A" | "B" | "C" | "D"
  text: string;
  imageUrl?: string;
}

export type AnswerValue = string | string[] | number | null;

export interface QuestionDTO {
  _id: string;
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
  correctAnswer?: string | string[] | number;
  marksPositive: number;
  marksNegative: number;
  partialMarking: boolean;
  solution?: string;
  difficulty: Difficulty;
  paperSection?: string;
}

export interface TestConfigInput {
  title?: string;
  mode: TestMode;
  subjects: Subject[];
  mainsPercent: number;
  advancedPercent: number;
  chapters: string[]; // empty means full syllabus
  questionCount?: number;
  durationMinutes?: number;
  candidateName?: string;
}

export interface SubjectBreakdown {
  subject: Subject;
  score: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  partial: number;
  unattempted: number;
  totalQuestions: number;
  accuracy: number;
  attemptRate: number;
  avgTimeSeconds: number;
  mainsScore: number;
  mainsMaxScore: number;
  mainsCorrect: number;
  mainsAttempted: number;
  mainsTotal: number;
  advancedScore: number;
  advancedMaxScore: number;
  advancedCorrect: number;
  advancedAttempted: number;
  advancedTotal: number;
}

export interface ExamComparisonBreakdown {
  examType: ExamType;
  score: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  partial: number;
  unattempted: number;
  totalQuestions: number;
  accuracy: number;
  attemptRate: number;
}

export interface WeakConceptItem {
  subject: Subject;
  chapter: string;
  microConcept: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracy: number;
  negativeMarksLost: number;
  marksObtained: number;
  maxMarks: number;
  avgTimeSeconds: number;
  priorityScore: number;
  priorityLabel: "High Priority Focus" | "Needs Revision" | "Moderate";
}

export interface TelemetrySummary {
  FAST_ACCURATE: number;
  SLOW_ACCURATE: number;
  RUSHED_WRONG: number;
  OVERTIME_UNATTEMPTED: number;
  NORMAL_WRONG: number;
  NORMAL_UNATTEMPTED: number;
}

export interface AnalyticsReportDTO {
  totalScore: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  attemptRate: number;
  totalTimeSpentSeconds: number;
  correctCount: number;
  incorrectCount: number;
  partialCount: number;
  unattemptedCount: number;
  subjectBreakdown: SubjectBreakdown[];
  examComparison: ExamComparisonBreakdown[];
  telemetrySummary: TelemetrySummary;
  weakConcepts: WeakConceptItem[];
  topWeakestConcepts: WeakConceptItem[];
}

export interface QuestionResponseDTO {
  _id: string;
  attemptId: string;
  questionId: string;
  orderIndex: number;
  subject: Subject;
  selectedAnswer: AnswerValue;
  ntaStatus: NTAStatus;
  timeSpentSeconds: number;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  marksAwarded: number;
  telemetryCategory: TelemetryCategory;
  question?: QuestionDTO;
}

export interface TestAttemptDTO {
  _id: string;
  candidateName: string;
  testId: string;
  testSnapshot: {
    title: string;
    mode: TestMode;
    durationMinutes: number;
    totalMarks: number;
    subjects: Subject[];
  };
  status: "IN_PROGRESS" | "SUBMITTED";
  startedAt: string;
  submittedAt?: string;
  timeRemainingSeconds: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  accuracy: number;
  attemptRate: number;
  analytics?: AnalyticsReportDTO;
}
