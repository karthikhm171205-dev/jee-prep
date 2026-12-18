import { AnalysisDashboard } from "@/components/AnalysisDashboard";

export default async function AnalysisPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  return <AnalysisDashboard attemptId={attemptId} />;
}
