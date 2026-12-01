import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { apiError, readJson } from "@/lib/api";
import { insertProject } from "@/lib/db";
import { cloneRepository } from "@/lib/github";
import type { Project } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson<{
      fullName?: string;
      installationId?: string;
    }>(request);
    if (!body.fullName || !/^[\w.-]+\/[\w.-]+$/.test(body.fullName)) {
      throw new Error("A repository in owner/name format is required");
    }
    if (!body.installationId) throw new Error("An installation is required");

    const id = randomUUID();
    const destination = path.join(
      /* turbopackIgnore: true */ process.cwd(),
      "workspaces",
      id,
    );
    try {
      await cloneRepository(body.fullName, body.installationId, destination);
    } catch (error) {
      fs.rmSync(destination, { recursive: true, force: true });
      throw error;
    }

    const now = new Date().toISOString();
    const project: Project = {
      id,
      name: body.fullName.split("/")[1],
      source: "github",
      path: destination,
      repoUrl: `https://github.com/${body.fullName}`,
      githubInstallationId: body.installationId,
      githubRepoId: null,
      createdAt: now,
      updatedAt: now,
    };
    return Response.json({ project: insertProject(project) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
