"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Github,
  GitBranch,
  Loader2,
  Play,
  Rocket,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  Analysis,
  Deployment,
  GithubInstallation,
  GithubRepo,
  LogEntry,
  Project,
} from "@/lib/types";

type Config = {
  githubConfigured: boolean;
  deployEnabled: boolean;
  awsRegion: string;
  awsProfileConfigured: boolean;
  dockerAvailable: boolean;
  subnetsConfigured: boolean;
  opencodeModel: string | null;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & T;
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed with ${response.status}`);
  }
  return data;
}

function StatusPill({ status }: { status: string | null | undefined }) {
  const value = status ?? "—";
  const style =
    value === "running" || value === "complete"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
      : value === "failed"
        ? "border-red-500/40 bg-red-500/10 text-red-300"
        : ["queued", "building", "deploying", "running-analysis"].includes(value) ||
            value === "running"
          ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
          : "border-slate-600 bg-slate-800/60 text-slate-300";
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${style}`}
    >
      {value.replace("-", " ")}
    </span>
  );
}

function LogStream({ logs }: { logs: LogEntry[] }) {
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [logs.length]);

  if (!logs.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
        No log output yet.
      </div>
    );
  }
  return (
    <div className="h-64 overflow-y-auto rounded-lg border border-slate-800 bg-[#070a0f] p-3 font-mono text-xs leading-5">
      {logs.map((entry, index) => (
        <div
          key={`${entry.time}-${index}`}
          className={
            entry.level === "error"
              ? "text-red-300"
              : entry.level === "warn"
                ? "text-amber-300"
                : "text-slate-300"
          }
        >
          <span className="mr-2 text-slate-600">
            {new Date(entry.time).toLocaleTimeString()}
          </span>
          {entry.message}
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="truncate text-sm text-slate-200" title={String(value)}>
        {value || "—"}
      </div>
    </div>
  );
}

export default function Console() {
  const [config, setConfig] = useState<Config | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [selectedDeploymentId, setSelectedDeploymentId] = useState<
    string | null
  >(null);
  const [sourceTab, setSourceTab] = useState<"local" | "github">("local");
  const [detailTab, setDetailTab] = useState<"plan" | "activity">("plan");
  const [pathInput, setPathInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [installations, setInstallations] = useState<GithubInstallation[]>([]);
  const [githubConnected, setGithubConnected] = useState(false);
  const [installation, setInstallation] = useState("");
  const [repos, setRepos] = useState<GithubRepo[]>([]);

  const selectedProject = projects.find((project) => project.id === selectedId);
  const activeDeployment =
    deployments.find((deployment) => deployment.id === selectedDeploymentId) ??
    null;

  const refresh = useCallback(async () => {
    try {
      const [configData, projectData, deploymentData, ghData] = await Promise.all([
        request<Config>("/api/config"),
        request<{ projects: Project[] }>("/api/projects"),
        request<{ deployments: Deployment[] }>("/api/deployments"),
        request<{ installations: GithubInstallation[]; connected: boolean }>(
          "/api/github/installations",
        ).catch(() => ({ installations: [] as GithubInstallation[], connected: false })),
      ]);
      setConfig(configData);
      setProjects(projectData.projects);
      setDeployments(deploymentData.deployments);
      setInstallations(ghData.installations);
      setGithubConnected(ghData.connected);
      if (ghData.installations[0]) {
        setInstallation((current) => current || ghData.installations[0].id);
      }
      if (selectedId) {
        const analysisData = await request<{ analysis: Analysis | null }>(
          `/api/projects/${selectedId}/analysis`,
        );
        setAnalysis(analysisData.analysis);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [selectedId]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    void (async () => {
      try {
        const data = await request<{
          installations: GithubInstallation[];
          connected: boolean;
        }>("/api/github/installations");
        setInstallations(data.installations);
        setGithubConnected(data.connected);
        if (data.installations[0]) {
          setInstallation((current) => current || data.installations[0].id);
        }
      } catch {
        // GitHub is optional; the local flow still works.
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedId) setAnalysis(null);
    setApproved(false);
    setDetailTab("plan");
  }, [selectedId]);

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await action();
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(null);
    }
  }

  function addLocalProject() {
    void run("add", async () => {
      const data = await request<{ project: Project }>("/api/projects/local", {
        method: "POST",
        body: JSON.stringify({ path: pathInput }),
      });
      setPathInput("");
      setSelectedId(data.project.id);
    });
  }

  function startAnalysis() {
    if (!selectedId) return;
    void run("analyze", async () => {
      await request<{ analysisId: string }>("/api/analyze", {
        method: "POST",
        body: JSON.stringify({ projectId: selectedId }),
      });
      setDetailTab("plan");
    });
  }

  function approveAndDeploy() {
    if (!selectedId || !analysis?.plan || !approved) return;
    void run("deploy", async () => {
      const data = await request<{ deploymentId: string }>("/api/deploy", {
        method: "POST",
        body: JSON.stringify({
          projectId: selectedId,
          analysisId: analysis.id,
          approved: true,
        }),
      });
      setSelectedDeploymentId(data.deploymentId);
      setDetailTab("activity");
      setApproved(false);
    });
  }

  function connectGithub() {
    void run("github", async () => {
      const data = await request<{ url: string }>("/api/github/login");
      window.location.assign(data.url);
    });
  }

  function loadRepos(value = installation) {
    if (!value) return;
    void run("repos", async () => {
      const data = await request<{ repos: GithubRepo[] }>(
        `/api/github/repos?installation=${encodeURIComponent(value)}`,
      );
      setRepos(data.repos);
    });
  }

  function importRepo(repo: GithubRepo) {
    void run(`import:${repo.id}`, async () => {
      const data = await request<{ project: Project }>("/api/github/import", {
        method: "POST",
        body: JSON.stringify({
          fullName: repo.fullName,
          installationId: installation,
        }),
      });
      setSelectedId(data.project.id);
      setSourceTab("local");
      await refresh();
    });
  }

  function removeProject(project: Project) {
    void run(`delete:${project.id}`, async () => {
      await request(`/api/projects/${project.id}`, { method: "DELETE" });
      if (selectedId === project.id) setSelectedId(null);
    });
  }

  const plan = analysis?.plan ?? null;
  const analysisRunning = analysis?.status === "running";

  return (
    <main className="mx-auto max-w-[1400px] px-6 py-8">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-950/50">
              <Rocket className="size-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                CloudMan <span className="text-sky-400">v2</span>
              </h1>
              <p className="text-sm text-slate-400">
                Local repo → AI plan → approved AWS deployment
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300">
            <Server className="size-3.5 text-sky-400" />
            ECS Fargate · {config?.awsRegion ?? "…"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 ${
              config?.githubConfigured
                ? "border-slate-700 bg-slate-900 text-slate-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <Github className="size-3.5" />
            GitHub {config?.githubConfigured ? "ready" : "not configured"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 ${
              config?.deployEnabled
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <ShieldCheck className="size-3.5" />
            Apply {config?.deployEnabled ? "enabled" : "dry-run lock"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 ${
              config?.dockerAvailable
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            <Boxes className="size-3.5" />
            Docker {config?.dockerAvailable ? "running" : "stopped"}
          </span>
        </div>
      </header>

      {error && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-300 hover:text-white"
            aria-label="Dismiss error"
          >
            <XCircle className="size-4" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Sources
            </h2>
            <button
              onClick={() => void refresh()}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
              aria-label="Refresh"
            >
              <ArrowRight className="size-4 rotate-[-90deg]" />
            </button>
          </div>

          <div className="mb-4 flex rounded-lg bg-slate-950/60 p-1">
            {(["local", "github"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSourceTab(tab)}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-medium capitalize transition ${
                  sourceTab === tab
                    ? "bg-slate-800 text-white shadow"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {tab === "local" ? "Local disk" : "GitHub App"}
              </button>
            ))}
          </div>

          {sourceTab === "local" ? (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  value={pathInput}
                  onChange={(event) => setPathInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") addLocalProject();
                  }}
                  placeholder="C:\path\to\project"
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-sky-500"
                />
                <button
                  onClick={addLocalProject}
                  disabled={busy === "add" || !pathInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === "add" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <FolderOpen className="size-4" />
                  )}
                  Add
                </button>
              </div>

              <div className="space-y-2">
                {projects.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">
                    No projects yet. Add a folder or import a GitHub repo.
                  </p>
                )}
                {projects.map((project) => (
                  <button
                    key={project.id}
                    onClick={() => setSelectedId(project.id)}
                    className={`group w-full rounded-lg border px-3 py-3 text-left transition ${
                      selectedId === project.id
                        ? "border-sky-500/60 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {project.source === "github" ? (
                        <Github className="size-4 shrink-0 text-slate-400" />
                      ) : (
                        <FolderOpen className="size-4 shrink-0 text-slate-400" />
                      )}
                      <span className="flex-1 truncate text-sm font-medium text-slate-100">
                        {project.name}
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(event) => {
                          event.stopPropagation();
                          removeProject(project);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.stopPropagation();
                            removeProject(project);
                          }
                        }}
                        className="rounded p-1 text-slate-600 hover:bg-red-500/10 hover:text-red-400"
                        aria-label={`Remove ${project.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </span>
                    </div>
                    <div className="mt-1 truncate pl-6 font-mono text-[11px] text-slate-500">
                      {project.repoUrl ?? project.path}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {!config?.githubConfigured ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                  Configure the GitHub App credentials in{" "}
                  <code className="rounded bg-slate-950 px-1 py-0.5 text-xs">
                    .env
                  </code>{" "}
                  to enable imports. See README.md.
                </div>
              ) : !githubConnected ? (
                <button
                  onClick={connectGithub}
                  disabled={busy === "github"}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-200 disabled:opacity-50"
                >
                  {busy === "github" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Github className="size-4" />
                  )}
                  Connect GitHub App
                </button>
              ) : installations.length === 0 ? (
                <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
                  <p>
                    GitHub connected, but the Cloudman app isn’t installed on any
                    account or repositories yet.
                  </p>
                  <a
                    href="https://github.com/apps/cloudman-app/installations/new"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 font-medium text-slate-950 hover:bg-amber-300"
                  >
                    <ExternalLink className="size-4" />
                    Install GitHub App
                  </a>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-wide text-slate-500">
                      Installation
                    </label>
                    <select
                      value={installation}
                      onChange={(event) => setInstallation(event.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 outline-none focus:border-sky-500"
                    >
                      {installations.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.account}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => loadRepos()}
                      disabled={busy === "repos" || !installation}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      {busy === "repos" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <GitBranch className="size-4" />
                      )}
                      Load repositories
                    </button>
                  </div>
                  <div className="max-h-80 space-y-2 overflow-y-auto">
                    {repos.map((repo) => (
                      <div
                        key={repo.id}
                        className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="break-all text-sm leading-snug text-slate-200" title={repo.fullName}>
                            {repo.fullName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {repo.private ? "private" : "public"} ·{" "}
                            {repo.defaultBranch}
                          </div>
                        </div>
                        <button
                          onClick={() => importRepo(repo)}
                          disabled={busy === `import:${repo.id}`}
                          className="shrink-0 rounded-md bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                        >
                          {busy === `import:${repo.id}` ? "Importing…" : "Import"}
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                {selectedProject ? selectedProject.name : "Workspace"}
              </h2>
              {selectedProject && (
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {selectedProject.path}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg bg-slate-950/60 p-1">
                {(["plan", "activity"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setDetailTab(tab)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${
                      detailTab === tab
                        ? "bg-slate-800 text-white"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {tab === "activity" ? "Deployments" : "Plan"}
                  </button>
                ))}
              </div>
              <button
                onClick={startAnalysis}
                disabled={!selectedId || analysisRunning || busy === "analyze"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
              >
                {busy === "analyze" || analysisRunning ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                Analyze
              </button>
            </div>
          </div>

          {detailTab === "activity" ? (
            <div className="space-y-4">
              {deployments.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-700 p-10 text-center text-sm text-slate-500">
                  No deployments yet. Analyze a project and approve its plan.
                </div>
              )}
              <div className="space-y-2">
                {deployments.map((deployment) => (
                  <button
                    key={deployment.id}
                    onClick={() => setSelectedDeploymentId(deployment.id)}
                    className={`w-full rounded-lg border px-4 py-3 text-left ${
                      selectedDeploymentId === deployment.id
                        ? "border-sky-500/60 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm text-slate-200">
                        {deployment.plan?.name ?? deployment.id.slice(0, 8)}
                      </span>
                      <StatusPill status={deployment.status} />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {new Date(deployment.createdAt).toLocaleString()}
                      {deployment.serviceUrl ? ` · ${deployment.serviceUrl}` : ""}
                    </div>
                  </button>
                ))}
              </div>
              {activeDeployment && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <StatusPill status={activeDeployment.status} />
                    {activeDeployment.serviceUrl && (
                      <a
                        href={activeDeployment.serviceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                      >
                        {activeDeployment.serviceUrl}
                        <ExternalLink className="size-3.5" />
                      </a>
                    )}
                    {activeDeployment.error && (
                      <span className="text-red-300">
                        {activeDeployment.error}
                      </span>
                    )}
                  </div>
                  <LogStream logs={activeDeployment.logs} />
                </div>
              )}
            </div>
          ) : !selectedProject ? (
            <div className="rounded-lg border border-dashed border-slate-700 p-12 text-center">
              <Rocket className="mx-auto mb-3 size-8 text-slate-600" />
              <p className="text-sm text-slate-400">
                Select a project to get started.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                CloudMan will read the repo with local OpenCode and draft a
                deployment plan for your approval.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center gap-2">
                <StatusPill
                  status={
                    analysis?.status === "complete"
                      ? "complete"
                      : analysis?.status
                  }
                />
                {analysis && (
                  <span className="text-xs text-slate-500">
                    Updated {new Date(analysis.updatedAt).toLocaleTimeString()}
                  </span>
                )}
              </div>

              {analysis?.error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {analysis.error}
                </div>
              )}

              {analysis && analysis.logs.length > 0 && (
                <LogStream logs={analysis.logs} />
              )}

              {plan ? (
                <>
                  <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 md:grid-cols-4">
                    <Field label="Service" value={plan.name} />
                    <Field label="Runtime" value={plan.runtime} />
                    <Field label="Package manager" value={plan.packageManager} />
                    <Field label="Container port" value={plan.port} />
                    <Field label="Health path" value={plan.healthPath} />
                    <Field
                      label="Build command"
                      value={plan.buildCommand || "—"}
                    />
                    <Field
                      label="Start command"
                      value={plan.startCommand || "—"}
                    />
                    <Field
                      label="Env vars"
                      value={
                        plan.envVars.length ? plan.envVars.join(", ") : "none"
                      }
                    />
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                    <p className="text-sm text-slate-300">{plan.description}</p>
                    {plan.notes && (
                      <p className="mt-2 text-xs text-amber-300/90">
                        Note: {plan.notes}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      <Terminal className="size-3.5" /> Generated Dockerfile
                    </div>
                    <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-[#070a0f] p-4 text-xs leading-5 text-slate-300">
                      {plan.dockerfile}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="mt-0.5 size-5 shrink-0 text-sky-400" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-200">
                          Approve before AWS apply
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Nothing is created in AWS until you confirm. The plan
                          above is exactly what will be built and deployed.
                        </p>
                        {!config?.deployEnabled && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-300">
                            <AlertTriangle className="size-3.5" />
                            Real deployments are locked. Set
                            CLOUDMAN_V2_ALLOW_DEPLOY=1 in .env and restart.
                          </p>
                        )}
                        <label className="mt-3 flex items-center gap-2 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            checked={approved}
                            onChange={(event) =>
                              setApproved(event.target.checked)
                            }
                            className="size-4 accent-sky-500"
                          />
                          I reviewed this plan and approve deployment to AWS.
                        </label>
                        <button
                          onClick={approveAndDeploy}
                          disabled={
                            !approved ||
                            !config?.deployEnabled ||
                            busy === "deploy"
                          }
                          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {busy === "deploy" ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="size-4" />
                          )}
                          Approve &amp; Deploy
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : analysisRunning ? (
                <div className="flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
                  <Loader2 className="size-4 animate-spin" />
                  OpenCode is reading the repository and drafting a plan…
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-700 p-10 text-center text-sm text-slate-500">
                  No analysis yet. Press{" "}
                  <span className="font-medium text-slate-300">Analyze</span>{" "}
                  to draft a deployment plan.
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
