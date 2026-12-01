import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import type {
  Analysis,
  Deployment,
  DeployPlan,
  GithubInstallation,
  Project,
} from "./types";

const dataDir = path.join(/* turbopackIgnore: true */ process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

const isBuild = process.env.NEXT_PHASE === "phase-production-build";
export const db = new DatabaseSync(path.join(dataDir, "cloudmanv2.sqlite"));
if (!isBuild) {
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 10000;");
}

function query(sql: string) {
  return db.prepare(sql);
}

function initDb() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    source TEXT NOT NULL,
    path TEXT NOT NULL,
    repo_url TEXT,
    github_installation_id TEXT,
    github_repo_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    plan_json TEXT,
    raw TEXT,
    status TEXT NOT NULL DEFAULT 'running',
    error TEXT,
    logs_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS deployments (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    analysis_id TEXT,
    status TEXT NOT NULL,
    plan_json TEXT,
    service_url TEXT,
    error TEXT,
    logs_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_analyses_project ON analyses(project_id);
  CREATE INDEX IF NOT EXISTS idx_deployments_project ON deployments(project_id);

  CREATE TABLE IF NOT EXISTS github_oauth (
    state TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);
}

if (!isBuild) {
  for (let i = 0; i < 5; i++) {
    try { initDb(); break; } catch (e) {
      if (i === 4) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
  }
}

type ProjectRow = {
  id: string;
  name: string;
  source: string;
  path: string;
  repo_url: string | null;
  github_installation_id: string | null;
  github_repo_id: string | null;
  created_at: string;
  updated_at: string;
};

function projectFromRow(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    source: row.source as Project["source"],
    path: row.path,
    repoUrl: row.repo_url,
    githubInstallationId: row.github_installation_id,
    githubRepoId: row.github_repo_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listProjects(): Project[] {
  const rows = query(
    "SELECT * FROM projects ORDER BY updated_at DESC",
  ).all() as ProjectRow[];
  return rows.map(projectFromRow);
}

export function getProject(id: string): Project | null {
  const row = query("SELECT * FROM projects WHERE id = ?").get(id) as
    | ProjectRow
    | undefined;
  return row ? projectFromRow(row) : null;
}

export function insertProject(project: Project): Project {
  query(
    `INSERT INTO projects
      (id, name, source, path, repo_url, github_installation_id, github_repo_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    project.id,
    project.name,
    project.source,
    project.path,
    project.repoUrl,
    project.githubInstallationId,
    project.githubRepoId,
    project.createdAt,
    project.updatedAt,
  );
  return project;
}

export function deleteProject(id: string): void {
  query("DELETE FROM projects WHERE id = ?").run(id);
}

type AnalysisRow = {
  id: string;
  project_id: string;
  plan_json: string | null;
  raw: string | null;
  status: string;
  error: string | null;
  logs_json: string;
  created_at: string;
  updated_at: string;
};

function analysisFromRow(row: AnalysisRow): Analysis {
  return {
    id: row.id,
    projectId: row.project_id,
    plan: row.plan_json ? (JSON.parse(row.plan_json) as DeployPlan) : null,
    raw: row.raw ?? "",
    status: row.status as Analysis["status"],
    error: row.error,
    logs: JSON.parse(row.logs_json) as Analysis["logs"],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertAnalysis(analysis: Analysis): Analysis {
  query(
    `INSERT INTO analyses
      (id, project_id, plan_json, raw, status, error, logs_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    analysis.id,
    analysis.projectId,
    analysis.plan ? JSON.stringify(analysis.plan) : null,
    analysis.raw,
    analysis.status,
    analysis.error,
    JSON.stringify(analysis.logs),
    analysis.createdAt,
    analysis.updatedAt,
  );
  return analysis;
}

export function getAnalysis(id: string): Analysis | null {
  const row = query("SELECT * FROM analyses WHERE id = ?").get(id) as
    | AnalysisRow
    | undefined;
  return row ? analysisFromRow(row) : null;
}

export function latestAnalysis(projectId: string): Analysis | null {
  const row = query(
    "SELECT * FROM analyses WHERE project_id = ? ORDER BY created_at DESC LIMIT 1",
  ).get(projectId) as AnalysisRow | undefined;
  return row ? analysisFromRow(row) : null;
}

export function updateAnalysis(
  id: string,
  patch: Partial<
    Pick<Analysis, "status" | "plan" | "raw" | "error" | "logs">
  >,
): void {
  const current = getAnalysis(id);
  if (!current) return;
  const next: Analysis = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  query(
    `UPDATE analyses
        SET plan_json = ?, raw = ?, status = ?, error = ?, logs_json = ?, updated_at = ?
      WHERE id = ?`,
  ).run(
    next.plan ? JSON.stringify(next.plan) : null,
    next.raw,
    next.status,
    next.error,
    JSON.stringify(next.logs),
    next.updatedAt,
    id,
  );
}

export function appendAnalysisLog(
  id: string,
  message: string,
  level: "info" | "warn" | "error" = "info",
): void {
  const current = getAnalysis(id);
  if (!current) return;
  updateAnalysis(id, {
    logs: [
      ...current.logs,
      { time: new Date().toISOString(), level, message },
    ],
  });
}

type DeploymentRow = {
  id: string;
  project_id: string;
  analysis_id: string | null;
  status: string;
  plan_json: string | null;
  service_url: string | null;
  error: string | null;
  logs_json: string;
  created_at: string;
  updated_at: string;
};

function deploymentFromRow(row: DeploymentRow): Deployment {
  return {
    id: row.id,
    projectId: row.project_id,
    analysisId: row.analysis_id,
    status: row.status as Deployment["status"],
    plan: row.plan_json ? (JSON.parse(row.plan_json) as DeployPlan) : null,
    serviceUrl: row.service_url,
    error: row.error,
    logs: JSON.parse(row.logs_json) as Deployment["logs"],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertDeployment(deployment: Deployment): Deployment {
  query(
    `INSERT INTO deployments
      (id, project_id, analysis_id, status, plan_json, service_url, error, logs_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    deployment.id,
    deployment.projectId,
    deployment.analysisId,
    deployment.status,
    deployment.plan ? JSON.stringify(deployment.plan) : null,
    deployment.serviceUrl,
    deployment.error,
    JSON.stringify(deployment.logs),
    deployment.createdAt,
    deployment.updatedAt,
  );
  return deployment;
}

export function getDeployment(id: string): Deployment | null {
  const row = query("SELECT * FROM deployments WHERE id = ?").get(id) as
    | DeploymentRow
    | undefined;
  return row ? deploymentFromRow(row) : null;
}

export function listDeployments(projectId?: string): Deployment[] {
  const rows = projectId
    ? (query(
        "SELECT * FROM deployments WHERE project_id = ? ORDER BY created_at DESC",
      ).all(projectId) as DeploymentRow[])
    : (query(
        "SELECT * FROM deployments ORDER BY created_at DESC",
      ).all() as DeploymentRow[]);
  return rows.map(deploymentFromRow);
}

export function updateDeployment(
  id: string,
  patch: Partial<
    Pick<
      Deployment,
      "status" | "serviceUrl" | "error" | "logs" | "analysisId" | "plan"
    >
  >,
): void {
  const current = getDeployment(id);
  if (!current) return;
  const next: Deployment = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  query(
    `UPDATE deployments
        SET status = ?, analysis_id = ?, plan_json = ?, service_url = ?, error = ?, logs_json = ?, updated_at = ?
      WHERE id = ?`,
  ).run(
    next.status,
    next.analysisId,
    next.plan ? JSON.stringify(next.plan) : null,
    next.serviceUrl,
    next.error,
    JSON.stringify(next.logs),
    next.updatedAt,
    id,
  );
}

export function appendDeploymentLog(id: string, message: string, level: "info" | "warn" | "error" = "info"): void {
  const current = getDeployment(id);
  if (!current) return;
  const logs = [
    ...current.logs,
    { time: new Date().toISOString(), level, message },
  ];
  query("UPDATE deployments SET logs_json = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(logs),
    new Date().toISOString(),
    id,
  );
}

export function saveOAuthState(state: string): void {
  query(
    "INSERT INTO github_oauth (state, created_at) VALUES (?, ?)",
  ).run(state, new Date().toISOString());
}

export function consumeOAuthState(state: string): boolean {
  const row = query(
    "SELECT state FROM github_oauth WHERE state = ?",
  ).get(state) as { state: string } | undefined;
  if (!row) return false;
  query("DELETE FROM github_oauth WHERE state = ?").run(state);
  return true;
}

export function getSetting(key: string): string | null {
  const row = query("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  query(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}
