import { apiError } from "@/lib/api";
import { deleteProject, getProject } from "@/lib/db";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const project = getProject((await params).id);
  if (!project) return apiError(new Error("Project not found"), 404);
  return Response.json({ project });
}

export async function DELETE(_request: Request, { params }: Context) {
  const id = (await params).id;
  if (!getProject(id)) return apiError(new Error("Project not found"), 404);
  deleteProject(id);
  return Response.json({ ok: true });
}
