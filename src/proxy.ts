import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/supabase/env";

const PUBLIC_PATHS = ["/login", "/forgot-password", "/auth/callback"];

/** Refreshes the session cookie and keeps signed-out visitors on the login page. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/submit/") || pathname.startsWith("/listings/") || pathname.startsWith("/join/") || pathname.startsWith("/w/");

  const redirectTo = (path: string) => {
    const r = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  if (!signedIn && !isPublic) {
    const next = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return redirectTo(`/login${next}`);
  }
  if (pathname === "/login" && request.nextUrl.searchParams.has("ended")) {
    // The session was ended elsewhere, so the cookie that still looks valid must go
    const r = redirectTo("/login");
    request.cookies.getAll().filter((c) => c.name.startsWith("sb-")).forEach((c) => r.cookies.delete(c.name));
    return r;
  }
  if (signedIn && (pathname === "/login" || pathname === "/")) return redirectTo("/dashboard");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon-192.png|icon-512.png|ikhwan-arif.jpg|skyline.svg|arcs.svg|api/telegram/|api/whatsapp/|manifest.webmanifest).*)"],
};
