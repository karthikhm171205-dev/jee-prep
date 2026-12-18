import { Suspense } from "react";
import { AnalysisDashboard } from "@/components/AnalysisDashboard";

async function AnalysisPageInner({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  return <AnalysisDashboard attemptId={attemptId} />;
}

export default function AnalysisPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading Diagnostic Report...
        </div>
      }
    >
      <AnalysisPageInner params={params} />
    </Suspense>
  );
}
