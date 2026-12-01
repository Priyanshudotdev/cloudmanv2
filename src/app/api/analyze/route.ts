import { apiError, readJson } from "@/lib/api";
import { startAnalysis } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { projectId } = await readJson<{ projectId?: string }>(request);
    if (!projectId) throw new Error("projectId is required");
    const analysisId = startAnalysis(projectId);
    return Response.json({ analysisId }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
