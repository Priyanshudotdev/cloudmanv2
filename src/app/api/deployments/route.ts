import { listDeployments } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const projectId = new URL(request.url).searchParams.get("projectId");
  return Response.json({ deployments: listDeployments(projectId ?? undefined) });
}
