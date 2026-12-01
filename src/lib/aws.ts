import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  EC2Client,
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVpcsCommand,
} from "@aws-sdk/client-ec2";
import {
  ECRPUBLICClient,
  CreateRepositoryCommand,
  DescribeRepositoriesCommand,
  DescribeRegistriesCommand,
  GetAuthorizationTokenCommand,
} from "@aws-sdk/client-ecr-public";
import {
  ECSClient,
  CreateClusterCommand,
  CreateServiceCommand,
  DescribeClustersCommand,
  DescribeServicesCommand,
  RegisterTaskDefinitionCommand,
  UpdateServiceCommand,
} from "@aws-sdk/client-ecs";
import {
  ElasticLoadBalancingV2Client,
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  CreateTargetGroupCommand,
  DescribeListenersCommand,
  DescribeLoadBalancersCommand,
  DescribeTargetGroupsCommand,
  ModifyListenerCommand,
} from "@aws-sdk/client-elastic-load-balancing-v2";
import {
  CreateLogGroupCommand,
  CloudWatchLogsClient,
} from "@aws-sdk/client-cloudwatch-logs";
import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  GetRoleCommand,
  IAMClient,
} from "@aws-sdk/client-iam";
import { GetCallerIdentityCommand, STSClient } from "@aws-sdk/client-sts";
import type { DeployPlan } from "./types";
import type { LogSink } from "./logs";

function getRegion(): string {
  return process.env.AWS_REGION || "us-east-1";
}

function clients() {
  const region = getRegion();
  return {
    ec2: new EC2Client({ region }),
    ecr: new ECRPUBLICClient({ region: "us-east-1" }),
    ecs: new ECSClient({ region }),
    elb: new ElasticLoadBalancingV2Client({ region }),
    iam: new IAMClient({ region }),
    sts: new STSClient({ region }),
    logs: new CloudWatchLogsClient({ region }),
  };
}

export function deploymentAllowed(): boolean {
  return process.env.CLOUDMAN_V2_ALLOW_DEPLOY === "1";
}

/** Values that must never be copied into a plaintext ECS task definition. */
const SECRET_ENV_DENYLIST = new Set([
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "CLOUDMAN_V2_ALLOW_DEPLOY",
  "GITHUB_CLIENT_SECRET",
  "GITHUB_WEBHOOK_SECRET",
  "GITHUB_PRIVATE_KEY",
]);

let dockerCache: {
  at: number;
  value: { ok: boolean; version?: string; error?: string };
} | null = null;

export function dockerPreflight(force = false): {
  ok: boolean;
  version?: string;
  error?: string;
} {
  if (
    !force &&
    dockerCache &&
    Date.now() - dockerCache.at < 30_000
  ) {
    return dockerCache.value;
  }
  let value: { ok: boolean; version?: string; error?: string };
  try {
    const version = execFileSync(
      "docker",
      ["version", "--format", "{{.Server.Version}}"],
      {
        encoding: "utf8",
        timeout: 15000,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
    value = version
      ? { ok: true, version }
      : { ok: false, error: "Empty response" };
  } catch (error) {
    value = { ok: false, error: messageFor(error) };
  }
  dockerCache = { at: Date.now(), value };
  return value;
}

export async function awsPreflight(): Promise<{
  ok: boolean;
  account?: string;
  arn?: string;
  error?: string;
}> {
  try {
    const identity = await clients().sts.send(new GetCallerIdentityCommand({}));
    return { ok: true, account: identity.Account, arn: identity.Arn };
  } catch (error) {
    return { ok: false, error: messageFor(error) };
  }
}

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function sanitizeName(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "cloudman-app"
  );
}

async function runCommand(
  command: string,
  args: string[],
  options: {
    input?: string;
    timeoutMs?: number;
    env?: Record<string, string>;
  } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      env: { ...process.env, ...options.env },
    });
    let output = "";
    let errorOutput = "";
    const timer = setTimeout(
      () => child.kill(),
      options.timeoutMs ?? 15 * 60 * 1000,
    );
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      errorOutput += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(`${output}${errorOutput}`.trim());
      else
        reject(
          new Error(
            `${command} exited with ${code}: ${errorOutput.slice(-4000) || output.slice(-4000)}`,
          ),
        );
    });
    child.stdin.on("error", (error) => {
      // A short-lived process (e.g. docker login) can close stdin early.
      // Treat a broken pipe as "input already consumed", not a crash.
      if ((error as NodeJS.ErrnoException).code !== "EPIPE") {
        errorOutput += `\nstdin: ${error.message}`;
      }
    });
    if (options.input) child.stdin.write(options.input);
    child.stdin.end();
  });
}

async function waitFor<T>(
  label: string,
  load: () => Promise<T>,
  ready: (value: T) => boolean,
  timeoutMs = 240_000,
  abort?: (value: T) => string | null,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      lastError = undefined;
      last = await load();
    } catch (error) {
      // AWS APIs occasionally throttle or return transient 5xx responses.
      // Keep polling rather than failing an otherwise healthy deployment.
      lastError = error;
    }
    if (last !== undefined) {
      const failure = abort?.(last);
      if (failure) throw new Error(failure);
      if (ready(last)) return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  const detail = lastError ? `: ${messageFor(lastError)}` : "";
  throw new Error(`Timed out waiting for ${label}${detail}`);
}

function isMissing(error: unknown): boolean {
  const name = (error as { name?: string })?.name ?? "";
  const message = (error as { message?: string })?.message ?? "";
  return (
    name.includes("NotFound") ||
    name.includes("AlreadyExists") ||
    message.includes("does not exist") ||
    message.includes("not found") ||
    message.includes("cannot be found")
  );
}

export interface DeployResult {
  serviceName: string;
  clusterName: string;
  ecrRepository: string;
  image: string;
  targetGroupArn: string;
  loadBalancerArn: string;
  serviceUrl: string;
}

export async function deployToAws(
  plan: DeployPlan,
  projectPath: string,
  dockerfilePath: string,
  log: LogSink,
): Promise<DeployResult> {
  const c = clients();
  const region = getRegion();
  const identity = await c.sts.send(new GetCallerIdentityCommand({}));
  log(`AWS account ${identity.Account}, region ${region}`);

  const serviceName = sanitizeName(plan.name);
  const clusterName = "cloudmanv2";
  const logGroup = `/ecs/${serviceName}`;
  const tag = `v${Date.now().toString(36)}`;

  // 1. Public ECR repository (private ECR is blocked by an org SCP on this account)
  log("Ensuring public ECR repository");
  try {
    await c.ecr.send(new DescribeRepositoriesCommand({ repositoryNames: [serviceName] }));
  } catch (error) {
    if (!isMissing(error)) throw error;
    await c.ecr.send(new CreateRepositoryCommand({ repositoryName: serviceName }));
  }
  // Creating the first repo assigns a default registry alias; fetch it now.
  const registries = await c.ecr.send(new DescribeRegistriesCommand({}));
  const registry = registries.registries?.[0];
  const alias = registry?.aliases?.find((a: { defaultRegistryAlias?: boolean; name?: string }) => a.defaultRegistryAlias)?.name
    ?? registry?.aliases?.[0]?.name
    ?? registry?.registryId;
  if (!alias) throw new Error("Public ECR registry alias unavailable");
  const repositoryUri = `public.ecr.aws/${alias}/${serviceName}`;

  // 2. Build and push image
  const image = `${repositoryUri}:${tag}`;
  log("Logging in to ECR");
  const auth = await c.ecr.send(new GetAuthorizationTokenCommand({}));
  const token = auth.authorizationData?.authorizationToken;
  if (!token) throw new Error("No ECR authorization token");
  // On Windows, Docker Desktop's credential helper (wincred) fails with
  // "The stub received bad data." when saving credentials. Avoid `docker login`
  // entirely by writing the base64 auth token directly into a docker config
  // file's "auths" section, which docker push reads without invoking a helper.
  const dockerConfigDir = path.join(process.cwd(), "data", "docker-config");
  fs.mkdirSync(dockerConfigDir, { recursive: true });
  fs.writeFileSync(
    path.join(dockerConfigDir, "config.json"),
    JSON.stringify({ auths: { "public.ecr.aws": { auth: token } } }),
    "utf8",
  );

  log(`Building image ${image}`);
  // The generated Dockerfile may use BuildKit heredocs for nginx config.
  const buildOutput = await runCommand(
    "docker",
    ["build", "-f", dockerfilePath, "-t", image, projectPath],
    { env: { DOCKER_BUILDKIT: "1", DOCKER_CONFIG: dockerConfigDir } },
  );
  for (const line of buildOutput.split("\n").filter(Boolean).slice(-12)) {
    log(`build: ${line}`);
  }
  log("Pushing image to ECR");
  await runCommand("docker", ["push", image], {
    env: { DOCKER_CONFIG: dockerConfigDir },
  });

  // 3. IAM execution role
  log("Ensuring ECS task execution role");
  const roleName = "cloudmanv2EcsExecutionRole";
  try {
    await c.iam.send(new GetRoleCommand({ RoleName: roleName }));
  } catch (error) {
    if (!isMissing(error)) throw error;
    await c.iam.send(
      new CreateRoleCommand({
        RoleName: roleName,
        AssumeRolePolicyDocument: JSON.stringify({
          Version: "2012-10-17",
          Statement: [
            {
              Effect: "Allow",
              Principal: { Service: "ecs-tasks.amazonaws.com" },
              Action: "sts:AssumeRole",
            },
          ],
        }),
      }),
    );
  }
  await c.iam.send(
    new AttachRolePolicyCommand({
      RoleName: roleName,
      PolicyArn:
        "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy",
    }),
  );
  // IAM is eventually consistent; ECS can reject a just-created role.
  log("Waiting for IAM role propagation");
  await new Promise((resolve) => setTimeout(resolve, 10_000));
  const role = await c.iam.send(new GetRoleCommand({ RoleName: roleName }));
  if (!role.Role?.Arn) throw new Error("ECS execution role has no ARN");

  // 4. ECS cluster
  log(`Ensuring ECS cluster ${clusterName}`);
  const existingClusters = await c.ecs.send(
    new DescribeClustersCommand({ clusters: [clusterName] }),
  );
  if (!existingClusters.clusters?.length) {
    await c.ecs.send(new CreateClusterCommand({ clusterName }));
  }

  // 5. Networking. Honour explicit subnets (accounts without a default VPC),
  // otherwise discover public subnets in the default VPC.
  const configuredSubnets = (process.env.AWS_SUBNET_IDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  let vpcId: string;
  let subnetIds: string[];

  if (configuredSubnets.length > 0) {
    log("Using AWS_SUBNET_IDS for the load balancer and ECS tasks");
    subnetIds = configuredSubnets.slice(0, 3);
    const described = await c.ec2.send(
      new DescribeSubnetsCommand({ SubnetIds: subnetIds }),
    );
    const resolvedVpc = described.Subnets?.[0]?.VpcId;
    if (!resolvedVpc) {
      throw new Error("Unable to resolve a VPC from AWS_SUBNET_IDS");
    }
    const azs = new Set(
      (described.Subnets ?? [])
        .map((subnet) => subnet.AvailabilityZone)
        .filter(Boolean),
    );
    if (azs.size < 2) {
      throw new Error(
        "AWS_SUBNET_IDS must contain subnets in at least two availability zones",
      );
    }
    vpcId = resolvedVpc;
  } else {
    log("Resolving default VPC and subnets");
    const vpcs = await c.ec2.send(
      new DescribeVpcsCommand({
        Filters: [{ Name: "isDefault", Values: ["true"] }],
      }),
    );
    const maybeVpcId = vpcs.Vpcs?.[0]?.VpcId;
    if (!maybeVpcId) {
      throw new Error(
        "No default VPC found in this region. Set AWS_SUBNET_IDS to two public subnet IDs.",
      );
    }
    vpcId = maybeVpcId;
    const subnetsResponse = await c.ec2.send(
      new DescribeSubnetsCommand({
        Filters: [{ Name: "vpc-id", Values: [vpcId] }],
      }),
    );
    const seenAzs = new Set<string>();
    subnetIds = (subnetsResponse.Subnets ?? [])
      .filter((subnet) => subnet.AvailabilityZone && subnet.MapPublicIpOnLaunch)
      .filter((subnet) => {
        if (seenAzs.has(subnet.AvailabilityZone!)) return false;
        seenAzs.add(subnet.AvailabilityZone!);
        return true;
      })
      .slice(0, 3)
      .map((subnet) => subnet.SubnetId!)
      .filter(Boolean);
  }
  if (subnetIds.length < 2) {
    throw new Error(
      "Need at least two public subnets. Set AWS_SUBNET_IDS to two public subnet IDs in different availability zones.",
    );
  }

  async function ensureSecurityGroup(
    name: string,
    description: string,
  ): Promise<string> {
    const existing = await c.ec2.send(
      new DescribeSecurityGroupsCommand({
        Filters: [
          { Name: "group-name", Values: [name] },
          { Name: "vpc-id", Values: [vpcId] },
        ],
      }),
    );
    if (existing.SecurityGroups?.[0]?.GroupId) {
      return existing.SecurityGroups[0].GroupId;
    }
    try {
      const created = await c.ec2.send(
        new CreateSecurityGroupCommand({
          GroupName: name,
          Description: description,
          VpcId: vpcId,
        }),
      );
      return created.GroupId!;
    } catch (error) {
      // Another deployment may have created it between describe and create.
      const retry = await c.ec2.send(
        new DescribeSecurityGroupsCommand({
          Filters: [
            { Name: "group-name", Values: [name] },
            { Name: "vpc-id", Values: [vpcId] },
          ],
        }),
      );
      const groupId = retry.SecurityGroups?.[0]?.GroupId;
      if (groupId) return groupId;
      throw error;
    }
  }

  const configuredAlbSg = process.env.AWS_SECURITY_GROUP_ID?.trim();
  const albSgId =
    configuredAlbSg ||
    (await ensureSecurityGroup(
      `${serviceName}-alb`,
      "CloudMan v2 ALB public access",
    ));
  try {
    await c.ec2.send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: albSgId,
        IpPermissions: [
          {
            IpProtocol: "tcp",
            FromPort: 80,
            ToPort: 80,
            IpRanges: [
              { CidrIp: "0.0.0.0/0", Description: "HTTP from anywhere" },
            ],
          },
        ],
      }),
    );
  } catch (error) {
    if (!(error as { name?: string }).name?.includes("Duplicate")) throw error;
  }

  const taskSgId = await ensureSecurityGroup(
    `${serviceName}-task`,
    "CloudMan v2 ECS tasks",
  );
  try {
    await c.ec2.send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: taskSgId,
        IpPermissions: [
          {
            IpProtocol: "tcp",
            FromPort: plan.port,
            ToPort: plan.port,
            UserIdGroupPairs: [{ GroupId: albSgId }],
          },
        ],
      }),
    );
  } catch (error) {
    if (!(error as { name?: string }).name?.includes("Duplicate")) throw error;
  }

  // 6. Load balancer, target group, listener
  log("Ensuring Application Load Balancer");
  const albName = `cmv2-${serviceName}`.slice(0, 32);
  let albArn = process.env.AWS_ALB_ARN;
  if (!albArn) {
    let existingAlb: any;
    try {
      existingAlb = await c.elb.send(
        new DescribeLoadBalancersCommand({ Names: [albName] }),
      );
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    albArn = existingAlb?.LoadBalancers?.[0]?.LoadBalancerArn;
    if (!albArn) {
      const created = await c.elb.send(
        new CreateLoadBalancerCommand({
          Name: albName,
          Subnets: subnetIds,
          SecurityGroups: [albSgId],
          Scheme: "internet-facing",
          Type: "application",
        }),
      );
      albArn = created.LoadBalancers?.[0]?.LoadBalancerArn;
    }
    if (!albArn) throw new Error("Unable to create load balancer");
    await waitFor(
      "load balancer",
      async () =>
        (await c.elb.send(new DescribeLoadBalancersCommand({ LoadBalancerArns: [albArn!] })))
          .LoadBalancers?.[0],
      (alb) => alb?.State?.Code === "active",
    );
  }

  let targetGroupArn = process.env.AWS_TARGET_GROUP_ARN;
  if (!targetGroupArn) {
    const tgName = `cmv2-${serviceName}`.slice(0, 32);
    let existingTg: any;
    try {
      existingTg = await c.elb.send(
        new DescribeTargetGroupsCommand({ Names: [tgName] }),
      );
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    targetGroupArn = existingTg?.TargetGroups?.[0]?.TargetGroupArn;
    if (!targetGroupArn) {
      const created = await c.elb.send(
        new CreateTargetGroupCommand({
          Name: tgName,
          Port: plan.port,
          Protocol: "HTTP",
          VpcId: vpcId,
          TargetType: "ip",
          HealthCheckPath: plan.healthPath || "/",
          HealthCheckProtocol: "HTTP",
          Matcher: { HttpCode: "200-499" },
        }),
      );
      targetGroupArn = created.TargetGroups?.[0]?.TargetGroupArn;
    }
  }
  if (!targetGroupArn) throw new Error("Unable to create target group");

  const listeners = await c.elb.send(
    new DescribeListenersCommand({ LoadBalancerArn: albArn }),
  );
  const httpListener = listeners.Listeners?.find(
    (listener) => listener.Port === 80,
  );
  if (!httpListener) {
    await c.elb.send(
      new CreateListenerCommand({
        LoadBalancerArn: albArn,
        Protocol: "HTTP",
        Port: 80,
        DefaultActions: [{ Type: "forward", TargetGroupArn: targetGroupArn }],
      }),
    );
  } else if (
    httpListener.DefaultActions?.[0]?.TargetGroupArn !== targetGroupArn
  ) {
    log("Pointing the existing HTTP listener at the current target group");
    await c.elb.send(
      new ModifyListenerCommand({
        ListenerArn: httpListener.ListenerArn,
        DefaultActions: [{ Type: "forward", TargetGroupArn: targetGroupArn }],
      }),
    );
  }

  // 7. Task definition
  log(`Ensuring CloudWatch log group ${logGroup}`);
  try {
    await c.logs.send(new CreateLogGroupCommand({ logGroupName: logGroup }));
  } catch (error) {
    if ((error as { name?: string }).name !== "ResourceAlreadyExistsException") {
      throw error;
    }
  }

  log("Registering ECS task definition");
  const environment = Object.entries(process.env)
    .filter(
      ([key]) => plan.envVars.includes(key) && !SECRET_ENV_DENYLIST.has(key),
    )
    .map(([name, value]) => ({ name, value: value ?? "" }));
  const taskDef = await c.ecs.send(
    new RegisterTaskDefinitionCommand({
      family: serviceName,
      networkMode: "awsvpc",
      requiresCompatibilities: ["FARGATE"],
      cpu: "512",
      memory: "1024",
      executionRoleArn: role.Role.Arn,
      taskRoleArn: role.Role.Arn,
      containerDefinitions: [
        {
          name: serviceName,
          image,
          essential: true,
          portMappings: [
            { containerPort: plan.port, protocol: "tcp" },
          ],
          environment,
          logConfiguration: {
            logDriver: "awslogs",
            options: {
              "awslogs-group": logGroup,
              "awslogs-region": region,
              "awslogs-stream-prefix": "ecs",
            },
          },
        },
      ],
    }),
  );
  const taskDefinitionArn = taskDef.taskDefinition?.taskDefinitionArn;
  if (!taskDefinitionArn) throw new Error("Task definition registration failed");

  // 8. ECS service
  log(`Deploying ECS service ${serviceName}`);
  const networkConfiguration = {
    awsvpcConfiguration: {
      subnets: subnetIds,
      securityGroups: [taskSgId],
      assignPublicIp: "ENABLED" as const,
    },
  };
  const services = await c.ecs.send(
    new DescribeServicesCommand({
      cluster: clusterName,
      services: [serviceName],
    }),
  );
  if (services.services?.length) {
    await c.ecs.send(
      new UpdateServiceCommand({
        cluster: clusterName,
        service: serviceName,
        taskDefinition: taskDefinitionArn,
        networkConfiguration,
        forceNewDeployment: true,
        healthCheckGracePeriodSeconds: 60,
      }),
    );
  } else {
    await c.ecs.send(
      new CreateServiceCommand({
        cluster: clusterName,
        serviceName,
        taskDefinition: taskDefinitionArn,
        launchType: "FARGATE",
        desiredCount: 1,
        healthCheckGracePeriodSeconds: 60,
        networkConfiguration,
        loadBalancers: [
          {
            targetGroupArn,
            containerName: serviceName,
            containerPort: plan.port,
          },
        ],
      }),
    );
  }

  log("Waiting for the service to become stable");
  await waitFor(
    "ECS service",
    () =>
      c.ecs.send(
        new DescribeServicesCommand({
          cluster: clusterName,
          services: [serviceName],
        }),
      ),
    (result) => {
      const service = result.services?.[0];
      return Boolean(
        service &&
          service.desiredCount &&
          service.runningCount &&
          service.runningCount >= service.desiredCount &&
          service.deployments?.length === 1,
      );
    },
    240_000,
    (result) => {
      const failure = result.failures?.[0];
      if (failure) {
        return `ECS service failure: ${failure.reason ?? "unknown"}`;
      }
      const rollout = result.services?.[0]?.deployments?.[0];
      if (rollout?.rolloutState === "FAILED") {
        const failed = rollout.failedTasks ?? 0;
        return `ECS rollout failed (${failed} failed task${failed === 1 ? "" : "s"}). Check CloudWatch logs at /ecs/${serviceName}.`;
      }
      return null;
    },
  );

  const albInfo = await c.elb.send(
    new DescribeLoadBalancersCommand({ LoadBalancerArns: [albArn] }),
  );
  const dnsName = albInfo.LoadBalancers?.[0]?.DNSName;
  if (!dnsName) throw new Error("Load balancer has no DNS name");

  log(`Deployment live at http://${dnsName}`);
  return {
    serviceName,
    clusterName,
    ecrRepository: serviceName,
    image,
    targetGroupArn,
    loadBalancerArn: albArn,
    serviceUrl: `http://${dnsName}`,
  };
}
