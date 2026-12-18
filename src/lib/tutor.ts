import type {
  AnswerValue,
  QuestionDTO,
  TelemetryCategory,
} from "@/types/jee";

export interface TutorMessage {
  role: "user" | "assistant";
  content: string;
}

export interface TutorContextInput {
  question: QuestionDTO;
  selectedAnswer: AnswerValue;
  isCorrect: boolean;
  isPartiallyCorrect: boolean;
  marksAwarded: number;
  timeSpentSeconds: number;
  telemetryCategory: TelemetryCategory;
}

function formatAnswer(val: AnswerValue | string | string[] | number | undefined): string {
  if (val === null || val === undefined || val === "") return "Unattempted";
  if (Array.isArray(val)) return val.length > 0 ? val.join(", ") : "Unattempted";
  return String(val);
}

function extractFormulasFromText(text: string): string[] {
  const matches = text.match(/(\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n])+?\$)/g) ?? [];
  const unique: string[] = [];
  for (const m of matches) {
    const cleaned = m.trim();
    if (cleaned.length > 4 && !unique.includes(cleaned)) {
      unique.push(cleaned);
    }
    if (unique.length >= 4) break;
  }
  return unique;
}

function extractSpoilerFreeHintFormula(solution: string): string | null {
  const formulas = extractFormulasFromText(solution);
  if (formulas.length === 0) return null;
  const first = formulas[0];
  const isDisplay = first.startsWith("$$") && first.endsWith("$$");
  const inner = isDisplay ? first.slice(2, -2).trim() : first.slice(1, -1).trim();

  // Keep only the symbolic relation (LHS = symbolic RHS), stripping numeric substitutions or \implies results
  const beforeImplies = inner.split(/\\implies|\\Rightarrow/)[0]?.trim() ?? inner;
  const eqParts = beforeImplies.split("=");
  const symbolic =
    eqParts.length >= 2
      ? `${eqParts[0].trim()} = ${eqParts[1].trim()}`
      : beforeImplies;

  return `$${symbolic}$`;
}

function splitSolutionSteps(solution: string): string[] {
  const rawLines = solution
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawLines.length >= 2) {
    return rawLines;
  }

  // Fallback sentence split while keeping LaTeX intact
  return solution
    .split(/(?<=\.)\s+(?=[A-Z$])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildTutorSystemPrompt(ctx: TutorContextInput): string {
  const { question, selectedAnswer, isCorrect, isPartiallyCorrect, marksAwarded, timeSpentSeconds, telemetryCategory } = ctx;
  const optionsText =
    question.options && question.options.length > 0
      ? question.options.map((o) => `(${o.id}) ${o.text}`).join("\n")
      : "(Numerical / Integer type question — no options)";

  return [
    "You are an expert IIT-JEE Physics, Chemistry, and Mathematics tutor helping a student understand a PYQ they struggled with after a mock test.",
    "Always format mathematical equations and chemical formulas using LaTeX ($...$ inline and $$...$$ display).",
    "Be encouraging, crystal clear, and concise. Highlight the underlying micro-concept and how to avoid negative-marking traps.",
    `Subject -> Chapter -> Micro-Concept: ${question.subject} -> ${question.chapter} -> ${question.microConcept}`,
    `Exam Tag: JEE ${question.examType} ${question.year}${question.shift ? ` (${question.shift})` : ""}`,
    `Question: ${question.questionText}`,
    `Options:\n${optionsText}`,
    `Correct Answer: ${formatAnswer(question.correctAnswer)}`,
    `Student's Answer: ${formatAnswer(selectedAnswer)} | Marks Awarded: ${marksAwarded} | Correct: ${isCorrect} | Partial: ${isPartiallyCorrect} | Time Spent: ${timeSpentSeconds}s | Telemetry: ${telemetryCategory}`,
    `Official Solution:\n${question.solution ?? ""}`,
  ].join("\n\n");
}

export function generateBuiltInTutorResponse(
  ctx: TutorContextInput,
  userPrompt: string
): string {
  const q = ctx.question;
  const promptLower = userPrompt.toLowerCase();
  const userAns = formatAnswer(ctx.selectedAnswer);
  const correctAns = formatAnswer(q.correctAnswer);
  const solution = q.solution ?? "";
  const steps = splitSolutionSteps(solution);
  const formulas = extractFormulasFromText(solution);

  // 1. Hint without spoiling the final answer
  if (
    promptLower.includes("hint") ||
    promptLower.includes("clue") ||
    promptLower.includes("start") ||
    promptLower.includes("approach")
  ) {
    const hintFormula = extractSpoilerFreeHintFormula(solution);
    const firstFormula = hintFormula
      ? `\n\n**Key starting relation:** ${hintFormula}`
      : "";
    return (
      `Here is a spoiler-free hint for **${q.chapter} (${q.microConcept})**:\n\n` +
      `1. Identify all given values and their units carefully.\n` +
      `2. Apply the core governing principle of **${q.microConcept}**.${firstFormula}\n\n` +
      `Substitute the given quantities into this relation and check which option matches—ask **"Explain step-by-step"** whenever you want to verify the full calculation!`
    );
  }

  // 2. Key formula & concept summary
  if (
    promptLower.includes("formula") ||
    promptLower.includes("concept") ||
    promptLower.includes("theory") ||
    promptLower.includes("revise")
  ) {
    const formulaBlock =
      formulas.length > 0
        ? formulas.map((f, idx) => `${idx + 1}. ${f}`).join("\n")
        : "Apply the standard definition and governing equation for this concept.";

    return (
      `**Concept Revision: ${q.subject} → ${q.chapter} → ${q.microConcept}**\n\n` +
      `**Key Equations / Expressions used here:**\n${formulaBlock}\n\n` +
      `**Exam Tip:** Questions on **${q.microConcept}** (seen in JEE ${q.examType === "MAINS" ? "Main" : "Advanced"} ${q.year}) test whether you check signs, units, and boundary conditions before picking an option.`
    );
  }

  // 3. Why was my answer wrong / Mistake & trap diagnosis
  if (
    promptLower.includes("wrong") ||
    promptLower.includes("mistake") ||
    promptLower.includes("trap") ||
    promptLower.includes("avoid") ||
    promptLower.includes("why")
  ) {
    let diagnosis = "";
    if (ctx.isCorrect) {
      diagnosis = `You actually solved this **correctly** (**${userAns}**) in **${ctx.timeSpentSeconds}s**!`;
    } else if (userAns === "Unattempted") {
      diagnosis =
        ctx.telemetryCategory === "OVERTIME_UNATTEMPTED"
          ? `You spent **${ctx.timeSpentSeconds}s** on this question and left it **unattempted** (Time Sink). When a problem on **${q.microConcept}** takes more than 90s without a clear path, mark it for review and return after finishing quicker questions.`
          : `You left this question **unattempted** (spending ${ctx.timeSpentSeconds}s). Recognizing **${q.microConcept}** early lets you decide quickly whether to solve or skip.`;
    } else if (ctx.isPartiallyCorrect) {
      diagnosis = `You selected **${userAns}** and earned **+${ctx.marksAwarded} partial marks**! None of your selected options were wrong, but you missed one or more additional valid statements in **${correctAns}**. Verify every option independently for JEE Advanced Multiple-Correct questions.`;
    } else {
      const speedNote =
        ctx.telemetryCategory === "RUSHED_WRONG"
          ? `Because you answered in just **${ctx.timeSpentSeconds}s**, this became a **Rushed & Wrong** negative-marking trap (**${ctx.marksAwarded} marks**). Slow down by 15 seconds to double-check signs and substitutions.`
          : `You chose **${userAns}** (spending ${ctx.timeSpentSeconds}s), whereas the correct answer is **${correctAns}** (costing **${Math.abs(ctx.marksAwarded)}** negative marks).`;

      const selectedOptObj = q.options?.find((o) => o.id === userAns);
      const selectedDetail = selectedOptObj
        ? `\n\nYour selected option **(${selectedOptObj.id})** was ${selectedOptObj.text}.`
        : "";
      diagnosis = speedNote + selectedDetail;
    }

    return (
      `${diagnosis}\n\n` +
      `**Correct Reasoning (${q.microConcept}):**\n` +
      steps.map((s, i) => `**Step ${i + 1}:** ${s}`).join("\n\n") +
      `\n\n**Verified Answer:** **${correctAns}**`
    );
  }

  // 4. Default: Full Step-by-Step Walkthrough tailored to student's status
  const statusIntro = ctx.isCorrect
    ? `Nice work getting **${correctAns}** right in ${ctx.timeSpentSeconds}s! Here is the clean step-by-step recap:`
    : userAns === "Unattempted"
      ? `You skipped this **${q.chapter}** question (${ctx.timeSpentSeconds}s spent). Let's walk through how to solve **${q.microConcept}** cleanly:`
      : `You answered **${userAns}** (earned **${ctx.marksAwarded}** marks), while the correct answer is **${correctAns}**. Let's break down the exact solution:`;

  return (
    `${statusIntro}\n\n` +
    steps.map((s, i) => `**Step ${i + 1}:** ${s}`).join("\n\n") +
    `\n\n**Final Answer:** **${correctAns}**` +
    `\n\n*Need more help? Ask me **"Why was my answer wrong?"**, **"Key formula"**, or **"Give me a hint"**.*`
  );
}
