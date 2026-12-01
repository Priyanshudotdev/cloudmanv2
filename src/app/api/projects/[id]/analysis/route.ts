import { apiError } from "@/lib/api";
import { getProject, latestAnalysis } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = (await params).id;
  if (!getProject(id)) return apiError(new Error("Project not found"), 404);
  return Response.json({ analysis: latestAnalysis(id) });
}
