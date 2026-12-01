import { isGithubConfigured } from "@/lib/github";
import { deploymentAllowed, dockerPreflight } from "@/lib/aws";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    githubConfigured: isGithubConfigured(),
    deployEnabled: deploymentAllowed(),
    awsRegion: process.env.AWS_REGION || "us-east-1",
    awsProfileConfigured: Boolean(process.env.AWS_PROFILE),
    dockerAvailable: dockerPreflight().ok,
    subnetsConfigured: Boolean(process.env.AWS_SUBNET_IDS),
    opencodeModel: process.env.OPENCODE_MODEL || null,
  });
}
