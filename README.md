# CloudMan v2

A small standalone Next.js app that turns a local folder or a GitHub repository into an ECS Fargate + ALB deployment.

Flow:

1. Pick a project (local directory or GitHub App installation).
2. **Local OpenCode** reads the repo and returns a strict JSON `DeployPlan` (Dockerfile, ports, health path, env vars).
3. You review the plan and explicitly tick *“I reviewed this plan and approve deployment to AWS.”*
4. Only then does CloudMan build the image, push to ECR, and create/update the ECS service.

Nothing in AWS is created before approval. Real AWS writes are additionally gated behind `CLOUDMAN_V2_ALLOW_DEPLOY=1`.

> This is a separate project. The original `cloudman` repository is untouched.

## Requirements

- [Bun](https://bun.sh) 1.3+ (install/scripts)
- Node.js 22.5+ (Next.js runs on Node here and uses `node:sqlite`)
- [Docker](https://www.docker.com/) **daemon running** locally (required only for deployment). `GET /api/aws/status` reports readiness.
- [OpenCode CLI](https://opencode.ai) installed, authenticated, and usable locally. Analysis runs `opencode run --format json` as a subprocess, so it uses your CLI auth and config automatically. If you have not authenticated yet, run `opencode pair` and open the printed link.
- AWS credentials from a local AWS profile or environment variables — **never put keys in this repo or in chat**
- A GitHub App for GitHub imports (optional; local folders work without it)

## Quick start

```bash
cd C:\Users\priya\Code\rolexdotdev\cloudmanv2
cp .env.example .env
bun install
bun run dev
```

Open <http://localhost:3002>.

Useful commands:

```bash
bun run check-types   # TypeScript
bun run build         # production build
bun run start         # serve the production build on 3002
```

## Configuration (`.env`)

| Variable | Purpose |
| --- | --- |
| `OPENCODE_BIN` | Optional. Explicit path to the `opencode` executable. By default it is discovered from `PATH` (and from the global npm install on Windows). |
| `OPENCODE_MODEL` | Optional. `provider/model`, e.g. `anthropic/claude-sonnet-4-5`. Leave blank for your configured default. |
| `GITHUB_APP_ID` | GitHub App numeric ID. |
| `GITHUB_APP_SLUG` | App slug; scopes the OAuth prompt. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub App OAuth credentials. |
| `GITHUB_PRIVATE_KEY_PATH` | Path to the App private key `.pem`. Alternatively `GITHUB_PRIVATE_KEY` with `\n` escapes. |
| `GITHUB_CALLBACK_URL` | Must match the App callback URL. Default: `http://localhost:3002/api/github/callback`. |
| `AWS_REGION` | Target region. Default `us-east-1`. |
| `AWS_PROFILE` | Local AWS profile name. The SDK uses the standard credential chain. |
| `CLOUDMAN_V2_ALLOW_DEPLOY` | `1` enables real AWS writes. Anything else keeps deployments locked. |
| `AWS_ALB_ARN` / `AWS_TARGET_GROUP_ARN` | Optional. Reuse existing ALB/target group instead of creating one. |
| `AWS_SUBNET_IDS` | Optional. Comma-separated public subnet IDs in two AZs. Required when the region has no default VPC. |
| `AWS_SECURITY_GROUP_ID` | Optional. Existing security group for the ALB; tasks still get their own least-privilege group. |

### GitHub App setup

1. Create a GitHub App with **Repository contents: Read-only** permission.
2. Set the callback URL to `http://localhost:3002/api/github/callback`.
3. Generate a private key and point `GITHUB_PRIVATE_KEY_PATH` at it.
4. Install the App on the account(s) whose repos you want to import.
5. Click **Connect GitHub App** in the GitHub tab, then load and import repos.

OAuth user tokens are kept in an httpOnly cookie. Installation tokens are minted on demand from the App JWT and used only for the shallow clone (they are never written to disk or printed in logs).

### AWS prerequisites

The deployment is idempotent: it reuses the ECR repository, cluster, security groups, ALB, target group and listener when they already exist.

**Getting credentials (no access keys required).** Cancel the `aws configure` prompt — don't paste an access key. On AWS CLI 2.32+ run:

```powershell
aws login                     # opens the browser; pick your AWS Console session
aws sts get-caller-identity   # must show an Account and Arn
```

If asked for a region, use the one in `AWS_REGION` (default `us-east-1`). The CLI caches the temporary credentials under `%USERPROFILE%\.aws\login\cache` and refreshes them automatically for up to 12 hours; run `aws login` again after they expire. The bundled AWS SDK v3 reads the same `login_session` profile directly, so cloudmanv2 picks them up with no extra setup. If the identity is an IAM user/role rather than root, attach the AWS-managed `SignInLocalDevelopmentAccess` policy to it first. For IAM Identity Center, use `aws configure sso` + `aws sso login` instead.

Then check `GET /api/aws/status` — `"ready": true` means Docker and AWS are both usable.

Least-privilege permissions needed by the caller:

- `ecr:DescribeRepositories`, `ecr:CreateRepository`, `ecr:GetAuthorizationToken`, `ecr:BatchCheckLayerAvailability`, `ecr:InitiateLayerUpload`, `ecr:UploadLayerPart`, `ecr:CompleteLayerUpload`, `ecr:PutImage`
- `ecs:DescribeClusters`, `ecs:CreateCluster`, `ecs:DescribeServices`, `ecs:CreateService`, `ecs:UpdateService`, `ecs:RegisterTaskDefinition`
- `elasticloadbalancing:DescribeLoadBalancers`, `elasticloadbalancing:CreateLoadBalancer`, `elasticloadbalancing:DescribeTargetGroups`, `elasticloadbalancing:CreateTargetGroup`, `elasticloadbalancing:DescribeListeners`, `elasticloadbalancing:CreateListener`, `elasticloadbalancing:ModifyListener`
- `logs:CreateLogGroup` (task logs go to `/ecs/<service>`)
- `ec2:DescribeVpcs`, `ec2:DescribeSubnets`, `ec2:DescribeSecurityGroups`, `ec2:CreateSecurityGroup`, `ec2:AuthorizeSecurityGroupIngress`
- `iam:GetRole`, `iam:CreateRole`, `iam:AttachRolePolicy`, `iam:PassRole`
- `sts:GetCallerIdentity`

Docker also needs to be able to `docker login` to ECR using the token returned by the SDK.

The default VPC must have at least two public subnets in the chosen region, unless you supply `AWS_ALB_ARN` / `AWS_TARGET_GROUP_ARN`.

## Safety notes

- OpenCode analysis sessions are created with `read` allowed and `edit`/`bash` denied.
- The generated Dockerfile is written to `data/dockerfiles/<deployment-id>.Dockerfile`, not into your source repo. Docker still builds with your repo as the context.
- `data/`, `workspaces/`, `.env` and build artifacts are gitignored.
- `data/cloudmanv2.sqlite` stores project metadata, analyses, deployments and logs. It does **not** store AWS or GitHub tokens.
- Explicit approval is enforced server-side (`approved: true` on `POST /api/deploy`), not only by the UI checkbox.
- Only variables listed in the approved plan's `envVars` are forwarded into the ECS task definition, and AWS/GitHub credential values are explicitly denylisted so they never land in plaintext there. Use a task role or Secrets Manager for production secrets.
- Deployments fail fast with an actionable error if Docker is unreachable or AWS credentials cannot be resolved, before any job is recorded. Stale jobs left by a server crash are marked failed after 15 minutes.

## API surface

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness. |
| `GET` | `/api/aws/status` | Docker/AWS deployment readiness (503 when not ready). |
| `GET` | `/api/config` | Non-secret configuration/flags. |
| `GET` | `/api/projects` | Registered projects. |
| `POST` | `/api/projects/local` | Register a local folder: `{ "path": "..." }`. |
| `DELETE` | `/api/projects/:id` | Remove a project record. |
| `GET` | `/api/projects/:id/analysis` | Latest analysis. |
| `GET` | `/api/github/login` | Start App OAuth. |
| `GET` | `/api/github/callback` | OAuth callback (sets httpOnly cookies). |
| `GET` | `/api/github/installations` | Installations for the connected user. |
| `GET` | `/api/github/repos?installation=:id` | Repos visible to an installation. |
| `POST` | `/api/github/import` | `{ "fullName": "owner/repo", "installationId": "..." }`. |
| `POST` | `/api/analyze` | `{ "projectId": "..." }` → `{ "analysisId" }`. |
| `GET` | `/api/analyses/:id` | Analysis status, plan and logs. |
| `POST` | `/api/deploy` | `{ "projectId", "analysisId", "approved": true }` → `{ "deploymentId" }`. The server rejects the request unless `approved` is exactly `true`. |
| `GET` | `/api/deployments` | All deployments (or `?projectId=`). |
| `GET` | `/api/deployments/:id` | Deployment status and logs. |

## Troubleshooting

- **“Real deployments are disabled”** — set `CLOUDMAN_V2_ALLOW_DEPLOY=1` and restart the dev server.
- **“Docker is not available”** — start Docker Desktop and check `GET /api/aws/status`.
- **“AWS credentials are unavailable”** — configure the default AWS profile or `AWS_PROFILE`; `aws sts get-caller-identity` must succeed.
- **“No default VPC found”** — set `AWS_SUBNET_IDS` to two public subnet IDs in different AZs, or provide existing ALB/target group ARNs.
- **OpenCode returns invalid JSON** — the model ignored the format instruction. Set `OPENCODE_MODEL` to a model that reliably follows JSON output and retry.
- **GitHub repo list empty** — confirm the App is installed on that account and has repository contents read access.

## Live deployment

- React demo: http://cmv2-cloudman-react-demo-1018452437.us-east-1.elb.amazonaws.com (HTTP 200 verified)
- Memory game: http://cmv2-memory-game-930141155.us-east-1.elb.amazonaws.com

