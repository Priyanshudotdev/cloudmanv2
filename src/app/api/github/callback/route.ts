import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import {
  exchangeCodeForUserToken,
  listInstallations,
  validateState,
} from "@/lib/github";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code) throw new Error("Missing OAuth code");
    if (!state || !validateState(state)) {
      throw new Error("Invalid or expired OAuth state");
    }

    const token = await exchangeCodeForUserToken(code);
    const installations = await listInstallations(token);

    const redirect = NextResponse.redirect(new URL("/", request.url));
    const cookieOptions = {
      httpOnly: true,
      sameSite: "lax" as const,
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
    };
    redirect.cookies.set("cmv2_gh_token", token, cookieOptions);
    if (installations[0]) {
      redirect.cookies.set(
        "cmv2_gh_installation",
        installations[0].id,
        cookieOptions,
      );
    }
    return redirect;
  } catch (error) {
    return apiError(error);
  }
}
