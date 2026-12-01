import { awsPreflight, deploymentAllowed, dockerPreflight } from "@/lib/aws";

export const dynamic = "force-dynamic";

export async function GET() {
  const [docker, aws] = await Promise.all([
    Promise.resolve(dockerPreflight(true)),
    awsPreflight(),
  ]);
  const ok = deploymentAllowed() && docker.ok && aws.ok;
  return Response.json(
    {
      ready: ok,
      deployEnabled: deploymentAllowed(),
      region: process.env.AWS_REGION || "us-east-1",
      docker,
      aws,
    },
    { status: ok ? 200 : 503 },
  );
}
