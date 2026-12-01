import { apiError } from "@/lib/api";
import { getDeployment } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const deployment = getDeployment((await params).id);
  if (!deployment) return apiError(new Error("Deployment not found"), 404);
  return Response.json({ deployment });
}
