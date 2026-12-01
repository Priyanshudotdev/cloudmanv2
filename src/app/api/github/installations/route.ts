import { cookies } from "next/headers";
import { apiError } from "@/lib/api";
import { listInstallations } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const token = (await cookies()).get("cmv2_gh_token")?.value;
    if (!token) return Response.json({ installations: [], connected: false });
    const installations = await listInstallations(token);
    return Response.json({ installations, connected: true });
  } catch (error) {
    return apiError(error);
  }
}
