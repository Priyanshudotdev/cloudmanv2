import { apiError, readJson } from "@/lib/api";
import { startDeployment } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson<{
      projectId?: string;
      analysisId?: string;
      approved?: boolean;
    }>(request);
    if (!body.projectId || !body.analysisId) {
      throw new Error("projectId and analysisId are required");
    }
    if (body.approved !== true) {
      throw new Error("You must explicitly approve the plan before deploying");
    }
    const deploymentId = await startDeployment(body.projectId, body.analysisId);
    return Response.json({ deploymentId }, { status: 202 });
  } catch (error) {
    return apiError(error);
  }
}
