import { cookies } from "next/headers";
import { apiError } from "@/lib/api";
import { listInstallationRepos } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const installation =
      url.searchParams.get("installation") ??
      (await cookies()).get("cmv2_gh_installation")?.value;
    if (!installation) {
      throw new Error("No GitHub App installation selected");
    }
    const repos = await listInstallationRepos(installation);
    return Response.json({ repos, installation });
  } catch (error) {
    return apiError(error);
  }
}
