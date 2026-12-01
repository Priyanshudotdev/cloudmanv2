import { createSign, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import {
  getSetting,
  setSetting,
  saveOAuthState,
  consumeOAuthState,
} from "./db";
import type { GithubInstallation, GithubRepo } from "./types";

const execFileAsync = promisify(execFile);

const GITHUB_API = "https://api.github.com";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

export function isGithubConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_APP_ID &&
      process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET &&
      (process.env.GITHUB_PRIVATE_KEY_PATH || process.env.GITHUB_PRIVATE_KEY),
  );
}

export function beginOAuth(): { url: string; state: string } {
  const state = randomBytes(24).toString("hex");
  saveOAuthState(state);
  const clientId = required("GITHUB_CLIENT_ID");
  const slug = process.env.GITHUB_APP_SLUG;
  const params = new URLSearchParams({
    client_id: clientId,
    state,
    allow_signup: "false",
  });
  // An App slug scopes the OAuth prompt to this App.
  if (slug) params.set("app", slug);
  return {
    state,
    url: `https://github.com/login/oauth/authorize?${params.toString()}`,
  };
}

export function validateState(state: string): boolean {
  return consumeOAuthState(state);
}

async function githubFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(15000),
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub API ${response.status}: ${body.slice(0, 500)}`);
  }
  return (await response.json()) as T;
}

export async function exchangeCodeForUserToken(code: string): Promise<string> {
  const response = await fetch(
    "https://github.com/login/oauth/access_token",
    {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: required("GITHUB_CLIENT_ID"),
        client_secret: required("GITHUB_CLIENT_SECRET"),
        code,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`GitHub OAuth exchange failed: ${response.status}`);
  }
  const data = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "No access token returned",
    );
  }
  return data.access_token;
}

type InstallationResponse = {
  total_count: number;
  installations: Array<{
    id: number;
    account?: { login: string; avatar_url: string } | null;
  }>;
};

export async function listInstallations(
  userToken: string,
): Promise<GithubInstallation[]> {
  const data = await githubFetch<InstallationResponse>(
    `${GITHUB_API}/user/installations?per_page=100`,
    userToken,
  );
  return data.installations.map((item) => ({
    id: String(item.id),
    account: item.account?.login ?? `installation-${item.id}`,
    avatarUrl: item.account?.avatar_url ?? null,
  }));
}

function appPrivateKey(): string {
  const filePath = process.env.GITHUB_PRIVATE_KEY_PATH;
  if (filePath) return fs.readFileSync(path.resolve(filePath), "utf8");
  const value = process.env.GITHUB_PRIVATE_KEY;
  if (!value) throw new Error("GITHUB_PRIVATE_KEY is not configured");
  return value.replace(/\\n/g, "\n");
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function createAppJwt(): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iat: now - 60,
      exp: now + 540,
      iss: required("GITHUB_APP_ID"),
    }),
  );
  const signature = createSign("RSA-SHA256")
    .update(`${header}.${payload}`)
    .sign(appPrivateKey());
  return `${header}.${payload}.${base64Url(signature)}`;
}

export async function getInstallationToken(
  installationId: string,
): Promise<string> {
  const jwt = createAppJwt();
  const response = await fetch(
    `${GITHUB_API}/app/installations/${installationId}/access_tokens`,
    {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${jwt}`, Accept: "application/json" },
    },
  );
  if (!response.ok) {
    throw new Error(
      `Unable to get installation token: ${response.status} ${await response.text()}`,
    );
  }
  const data = (await response.json()) as { token: string };
  return data.token;
}

type ReposResponse = {
  total_count: number;
  repositories: Array<{
    id: number;
    name: string;
    full_name: string;
    private: boolean;
    default_branch: string;
    clone_url: string;
  }>;
};

export async function listInstallationRepos(
  installationId: string,
): Promise<GithubRepo[]> {
  const token = await getInstallationToken(installationId);
  const data = await githubFetch<ReposResponse>(
    `${GITHUB_API}/installation/repositories?per_page=100`,
    token,
  );
  return data.repositories.map((repo) => ({
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    private: repo.private,
    defaultBranch: repo.default_branch,
    cloneUrl: repo.clone_url,
  }));
}

export async function cloneRepository(
  fullName: string,
  installationId: string,
  destination: string,
): Promise<void> {
  const token = await getInstallationToken(installationId);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const basic = Buffer.from(`x-access-token:${token}`).toString("base64");
  await execFileAsync(
    "git",
    [
      "-c",
      `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basic}`,
      "clone",
      "--depth",
      "1",
      `https://github.com/${fullName}.git`,
      destination,
    ],
    { timeout: 120_000, windowsHide: true },
  );
}

export function storeInstallation(installation: GithubInstallation): void {
  setSetting(
    `github:installation:${installation.id}`,
    JSON.stringify(installation),
  );
}

export function listStoredInstallations(): GithubInstallation[] {
  // Kept for future multi-installation UI; the user token is the source of truth.
  const raw = getSetting("github:installations");
  if (!raw) return [];
  try {
    return JSON.parse(raw) as GithubInstallation[];
  } catch {
    return [];
  }
}
