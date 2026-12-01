import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { apiError, readJson } from "@/lib/api";
import { insertProject, listProjects } from "@/lib/db";
import type { Project } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { path: inputPath } = await readJson<{ path?: string }>(request);
    if (!inputPath?.trim()) throw new Error("A local path is required");

    const resolved = path.resolve(inputPath.trim());
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Not a directory: ${resolved}`);
    }

    const existing = listProjects().find(
      (project) =>
        path.resolve(project.path).toLowerCase() === resolved.toLowerCase(),
    );
    if (existing) return Response.json({ project: existing });

    const now = new Date().toISOString();
    const project: Project = {
      id: randomUUID(),
      name: path.basename(resolved),
      source: "local",
      path: resolved,
      repoUrl: null,
      githubInstallationId: null,
      githubRepoId: null,
      createdAt: now,
      updatedAt: now,
    };
    return Response.json({ project: insertProject(project) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
