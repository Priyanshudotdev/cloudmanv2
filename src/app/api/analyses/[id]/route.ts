import { apiError } from "@/lib/api";
import { getAnalysis } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const analysis = getAnalysis((await params).id);
  if (!analysis) return apiError(new Error("Analysis not found"), 404);
  return Response.json({ analysis });
}
