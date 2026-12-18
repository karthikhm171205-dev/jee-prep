import { Suspense } from "react";
import { ExamInterface } from "@/components/ExamInterface";

async function TestPageInner({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  return <ExamInterface attemptId={attemptId} />;
}

export default function TestPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
          Loading NTA CBT Session...
        </div>
      }
    >
      <TestPageInner params={params} />
    </Suspense>
  );
}
