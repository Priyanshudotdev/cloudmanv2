import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  appendAnalysisLog,
  appendDeploymentLog,
  getAnalysis,
  getProject,
  insertAnalysis,
  insertDeployment,
  latestAnalysis,
  listDeployments,
  updateAnalysis,
  updateDeployment,
} from "./db";
import { analyzeRepository } from "./analyzer";
import {
  awsPreflight,
  deployToAws,
  deploymentAllowed,
  dockerPreflight,
} from "./aws";
import type { Analysis, DeployPlan, Deployment } from "./types";

const activeAnalyses = new Set<string>();
const activeDeployments = new Set<string>();

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function startAnalysis(projectId: string): string {
  const project = getProject(projectId);
  if (!project) throw new Error("Project not found");
  if (!fs.existsSync(project.path)) {
    throw new Error(`Project path no longer exists: ${project.path}`);
  }
  const running = latestAnalysis(projectId);
  if (running?.status === "running") {
    const age = Date.now() - Date.parse(running.updatedAt);
    if (Number.isFinite(age) && age < 10 * 60 * 1000) {
      throw new Error("An analysis is already running for this project");
    }
    // A crashed server can leave a stuck "running" row behind. Mark it failed
    // so the project is not permanently blocked.
    updateAnalysis(running.id, {
      status: "failed",
      error: "Analysis interrupted by server restart",
    });
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const analysis: Analysis = {
    id,
    projectId,
    plan: null,
    raw: "",
    status: "running",
    error: null,
    logs: [],
    createdAt: now,
    updatedAt: now,
  };
  insertAnalysis(analysis);
  activeAnalyses.add(id);

  void (async () => {
    try {
      const result = await analyzeRepository(project.path, (line, level) =>
        appendAnalysisLog(id, line, level),
      );
      updateAnalysis(id, {
        plan: result.plan,
        raw: result.raw,
        status: "complete",
      });
      appendAnalysisLog(id, "Plan is ready for review");
    } catch (error) {
      updateAnalysis(id, { status: "failed", error: message(error) });
      appendAnalysisLog(id, `Analysis failed: ${message(error)}`, "error");
    } finally {
      activeAnalyses.delete(id);
    }
  })();

  return id;
}

export async function startDeployment(
  projectId: string,
  analysisId: string,
): Promise<string> {
  if (!deploymentAllowed()) {
    throw new Error(
      "Real deployments are disabled. Set CLOUDMAN_V2_ALLOW_DEPLOY=1 to enable them.",
    );
  }

  // Fail synchronously with an actionable message instead of creating a job
  // that can only fail minutes later inside the background worker.
  const docker = dockerPreflight(true);
  if (!docker.ok) {
    throw new Error(`Docker is not available: ${docker.error}`);
  }
  const aws = await awsPreflight();
  if (!aws.ok) {
    throw new Error(`AWS credentials are unavailable: ${aws.error}`);
  }

  const project = getProject(projectId);
  if (!project) throw new Error("Project not found");
  if (!fs.existsSync(project.path)) {
    throw new Error(`Project path no longer exists: ${project.path}`);
  }

  const analysis = getAnalysis(analysisId);
  if (!analysis || analysis.projectId !== projectId) {
    throw new Error("Analysis not found for this project");
  }
  if (analysis.status !== "complete" || !analysis.plan) {
    throw new Error("Only a completed analysis can be deployed");
  }

  const busy = listDeployments(projectId).filter((deployment) =>
    ["queued", "building", "deploying"].includes(deployment.status),
  );
  if (busy.length > 0) {
    const stale = busy.filter((deployment) => {
      const age = Date.now() - Date.parse(deployment.updatedAt);
      return Number.isFinite(age) && age > 15 * 60 * 1000;
    });
    if (stale.length !== busy.length) {
      throw new Error("A deployment is already running for this project");
    }
    for (const deployment of stale) {
      updateDeployment(deployment.id, {
        status: "failed",
        error: "Deployment interrupted by server restart",
      });
    }
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const plan: DeployPlan = analysis.plan;
  const deployment: Deployment = {
    id,
    projectId,
    analysisId,
    status: "queued",
    plan,
    serviceUrl: null,
    error: null,
    logs: [],
    createdAt: now,
    updatedAt: now,
  };
  insertDeployment(deployment);
  activeDeployments.add(id);

  // Write the approved Dockerfile outside the user's repository so analysis
  // never mutates the source tree. Docker still uses the repo as build context.
  const dockerfilePath = path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "data",
    "dockerfiles",
    `${id}.Dockerfile`,
  );
  fs.mkdirSync(path.dirname(dockerfilePath), { recursive: true });
  fs.writeFileSync(dockerfilePath, plan.dockerfile, "utf8");

  void (async () => {
    const log = (line: string, level: "info" | "warn" | "error" = "info") => {
      appendDeploymentLog(id, line, level);
      if (line.startsWith("Registering ECS task definition")) {
        updateDeployment(id, { status: "deploying" });
      }
    };
    try {
      updateDeployment(id, { status: "building" });
      log("Starting approved deployment");
      const result = await deployToAws(plan, project.path, dockerfilePath, log);
      updateDeployment(id, {
        status: "running",
        serviceUrl: result.serviceUrl,
      });
      log(`Deployment finished: ${result.serviceUrl}`);
    } catch (error) {
      updateDeployment(id, { status: "failed", error: message(error) });
      log(`Deployment failed: ${message(error)}`, "error");
    } finally {
      activeDeployments.delete(id);
    }
  })();

  return id;
}
