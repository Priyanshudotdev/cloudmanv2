import { z } from "zod";

export const deployPlanSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  runtime: z.enum(["node", "python", "go", "static", "other"]),
  packageManager: z.string().default(""),
  installCommand: z.string().default(""),
  buildCommand: z.string().default(""),
  startCommand: z.string().default(""),
  port: z.number().int().min(1).max(65535).default(3000),
  healthPath: z.string().default("/"),
  envVars: z.array(z.string()).default([]),
  dockerfile: z.string().min(1),
  notes: z.string().default(""),
});

export type DeployPlan = z.infer<typeof deployPlanSchema>;

export type ProjectSource = "local" | "github";

export interface Project {
  id: string;
  name: string;
  source: ProjectSource;
  path: string;
  repoUrl: string | null;
  githubInstallationId: string | null;
  githubRepoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AnalysisStatus = "running" | "complete" | "failed";

export interface Analysis {
  id: string;
  projectId: string;
  plan: DeployPlan | null;
  raw: string;
  status: AnalysisStatus;
  error: string | null;
  logs: LogEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DeploymentStatus =
  | "queued"
  | "analyzing"
  | "building"
  | "deploying"
  | "running"
  | "failed";

export interface LogEntry {
  time: string;
  level: "info" | "warn" | "error";
  message: string;
}

export interface Deployment {
  id: string;
  projectId: string;
  analysisId: string | null;
  status: DeploymentStatus;
  plan: DeployPlan | null;
  serviceUrl: string | null;
  error: string | null;
  logs: LogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface GithubInstallation {
  id: string;
  account: string;
  avatarUrl: string | null;
}

export interface GithubRepo {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  cloneUrl: string;
}
