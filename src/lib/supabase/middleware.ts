import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabaseConfig, isSupabaseConfigured } from "@/lib/env";
import {
  REMEMBER_COOKIE,
  REMEMBER_MAX_AGE_SECONDS,
  isSecureCookieEnv,
} from "@/lib/cookies";

const AUTH_ROUTES = new Set(["/login", "/register", "/verify", "/forgot-password"]);

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    // Allow auth pages to render with a clear setup notice when env vars aren't set yet
    if (pathname === "/app" || pathname.startsWith("/app/")) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const remember = request.cookies.get(REMEMBER_COOKIE)?.value === "1";
  const secure = isSecureCookieEnv();
  const { url, key } = getPublicSupabaseConfig();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          const finalOptions: CookieOptions = {
            ...options,
            path: "/",
            sameSite: "lax",
            secure,
            httpOnly: options?.httpOnly ?? true,
          };
          if (options?.maxAge !== 0) {
            if (remember) {
              finalOptions.maxAge = REMEMBER_MAX_AGE_SECONDS;
            } else {
              delete finalOptions.maxAge;
              delete finalOptions.expires;
            }
          }
          supabaseResponse.cookies.set(name, value, finalOptions);
        }
      },
    },
  });

  // Always call getUser() so Supabase validates the JWT server-side
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAppRoute = pathname === "/app" || pathname.startsWith("/app/");

  if (isAppRoute && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  if (AUTH_ROUTES.has(pathname) && user && pathname !== "/verify") {
    const appUrl = request.nextUrl.clone();
    appUrl.pathname = "/app";
    appUrl.search = "";
    return NextResponse.redirect(appUrl);
  }

  if (pathname === "/") {
    const dest = request.nextUrl.clone();
    dest.pathname = user ? "/app" : "/login";
    dest.search = "";
    return NextResponse.redirect(dest);
  }

  return supabaseResponse;
}
