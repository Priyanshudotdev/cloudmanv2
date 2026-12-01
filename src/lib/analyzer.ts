import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deployPlanSchema, type DeployPlan } from "./types";
import type { LogSink } from "./logs";

export const ANALYSIS_PROMPT = `You are a senior platform engineer. Analyze the repository in the current working directory and produce a deployment plan for ECS Fargate behind an Application Load Balancer.

Rules:
- READ files only. Do not edit, create, or delete anything. Do not run shell commands.
- Do NOT call MCP tools or AWS tools of any kind. Use only local file read and glob tools.
- NEVER read inside node_modules, .next, .git, dist, build, data, or any vendor/generated directory.
- Inspect at most 10 files: the root package manifest, lockfile, framework config, any Dockerfile, and a few top-level source files.
- Produce a production-ready Dockerfile that builds and starts the app. Use a multi-stage build where sensible. The container must listen on 0.0.0.0 and respect the PORT environment variable if the framework supports it.
- Prefer Node/Bun projects with a build step; for static sites use an nginx stage. For Python use gunicorn or uvicorn. For Go build a static binary.
- The health check path should be a real, cheap endpoint. Use "/" if nothing better exists.

Return ONLY one JSON object, with no markdown fences and no surrounding prose:
{
  "name": "short-kebab-case-service-name",
  "description": "one sentence about the app",
  "runtime": "node" | "python" | "go" | "static" | "other",
  "packageManager": "bun|npm|pnpm|yarn|pip|none",
  "installCommand": "command used in Docker build, or empty",
  "buildCommand": "command used in Docker build, or empty",
  "startCommand": "command used at container start, or empty",
  "port": 3000,
  "healthPath": "/",
  "envVars": ["NAMES", "OF", "EXPECTED", "VARS"],
  "dockerfile": "full Dockerfile content with \\n escapes",
  "notes": "brief caveats or manual steps"
}`;

export function buildAnalysisPrompt(projectPath: string): string {
  return `${ANALYSIS_PROMPT}

The repository to analyze is exactly: ${projectPath}
Read files only from that absolute path. Never infer the repository from a previous session, a parent folder, or this tool's own working directory. The returned plan must describe the repository at the path above.`;
}

function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const candidates: string[] = [cleaned];
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first !== -1 && last > first) {
    candidates.push(cleaned.slice(first, last + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // try next
    }
  }
  throw new Error(
    `OpenCode did not return valid JSON. Raw output: ${text.slice(0, 1200)}`,
  );
}

function resolveOpenCodeCommand(): { command: string; prefixArgs: string[] } {
  const explicit = process.env.OPENCODE_BIN;
  if (explicit) return { command: explicit, prefixArgs: [] };

  if (process.platform === "win32") {
    // The npm shim is a .cmd batch file that Node cannot spawn directly.
    // Resolve the native executable inside the global npm package.
    try {
      const out = execFileSync(
        process.env.COMSPEC || "cmd.exe",
        ["/d", "/s", "/c", "where opencode"],
        { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
      );
      const shim = out
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean);
      if (shim) {
        const exe = join(
          dirname(shim),
          "node_modules",
          "@opencode",
          "cli",
          "bin",
          "opencode.exe",
        );
        if (existsSync(exe)) return { command: exe, prefixArgs: [] };
      }
    } catch {
      // fall through to the shell shim
    }
    return {
      command: process.env.COMSPEC || "cmd.exe",
      prefixArgs: ["/d", "/s", "/c", "opencode"],
    };
  }

  return { command: "opencode", prefixArgs: [] };
}

function quoteForCmd(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`;
}

async function runOpenCode(
  projectPath: string,
  args: string[],
  log: LogSink,
  timeoutMs = 5 * 60 * 1000,
): Promise<string> {
  const { command, prefixArgs } = resolveOpenCodeCommand();
  const useShell = prefixArgs.length > 0;

  const spawnArgs = useShell
    ? [
        ...prefixArgs.slice(0, -1),
        `${prefixArgs[prefixArgs.length - 1]} ${args.map(quoteForCmd).join(" ")}`,
      ]
    : [...prefixArgs, ...args];

  log(`Running ${command} run --format json`);

  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, spawnArgs, {
      cwd: projectPath,
      env: process.env,
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("OpenCode analysis timed out after 5 minutes"));
    }, timeoutMs);

    const finish = (error?: Error, value?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value ?? "");
    };

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => finish(error));
    child.on("close", (code) => {
      if (code !== 0) {
        finish(
          new Error(
            `OpenCode exited with code ${code}: ${stderr.trim().slice(-1000)}`,
          ),
        );
        return;
      }

      const text: string[] = [];
      for (const line of stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const event = JSON.parse(trimmed) as {
            type?: string;
            part?: { type?: string; text?: string };
          };
          if (event.type === "text" && event.part?.type === "text") {
            text.push(event.part.text ?? "");
          }
        } catch {
          // Ignore non-JSON diagnostic lines.
        }
      }
      finish(undefined, text.join(""));
    });
  });
}

export async function analyzeRepository(
  projectPath: string,
  log: LogSink,
): Promise<{ plan: DeployPlan; raw: string }> {
  log("Starting local OpenCode analysis");

  const model = process.env.OPENCODE_MODEL;
  if (model && model.indexOf("/") < 1) {
    throw new Error(
      "OPENCODE_MODEL must look like provider/model, e.g. anthropic/claude-sonnet-4-5",
    );
  }

  // Pass the prompt through a file so Windows command-line quoting cannot
  // corrupt the JSON example and newlines in ANALYSIS_PROMPT.
  const tempDir = await mkdtemp(join(tmpdir(), "cloudmanv2-"));
  const promptPath = join(tempDir, "analysis-prompt.txt");
  await writeFile(promptPath, buildAnalysisPrompt(projectPath), "utf8");

  try {
    const args = [
      "run",
      "--format",
      "json",
      "--auto",
      "--file",
      promptPath,
    ];
    if (model) args.push("--model", model);
    args.push(
      `Follow the attached instructions and analyze the repository at ${projectPath}.`,
    );

    const raw = (await runOpenCode(projectPath, args, log)).trim();
    if (!raw) {
      throw new Error("OpenCode returned no analysis text");
    }

    const parsed = extractJson(raw);
    const plan = deployPlanSchema.parse(parsed);
    log(`Analysis complete: ${plan.runtime} app on port ${plan.port}`);
    return { plan, raw };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
