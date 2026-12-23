import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Landing point for the links in confirmation and password-reset emails. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, code = q.get("code");
  if (code) {
    const { error } = await (await createClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(q.get("next") === "/reset" ? "/reset" : "/", request.url));
    console.error("[auth/callback]", error.code, error.message);
  }
  return NextResponse.redirect(new URL("/login?ralat=link", request.url));
}
