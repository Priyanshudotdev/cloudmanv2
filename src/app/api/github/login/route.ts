import { apiError } from "@/lib/api";
import { beginOAuth } from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(beginOAuth());
  } catch (error) {
    return apiError(error);
  }
}
