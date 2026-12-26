import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseConfig } from "@/lib/env";
import {
  REMEMBER_COOKIE,
  REMEMBER_MAX_AGE_SECONDS,
  isSecureCookieEnv,
} from "@/lib/cookies";

function applyRememberLifetime(
  options: CookieOptions | undefined,
  remember: boolean
): CookieOptions {
  const secure = isSecureCookieEnv();
  const base: CookieOptions = {
    ...options,
    path: "/",
    sameSite: "lax",
    secure,
    httpOnly: options?.httpOnly ?? true,
  };

  // Explicit deletion (maxAge === 0) must stay 0
  if (options?.maxAge === 0) {
    return base;
  }

  if (remember) {
    return {
      ...base,
      maxAge: REMEMBER_MAX_AGE_SECONDS,
    };
  }

  // Session cookie: omit maxAge & expires so it clears when the browser closes
  const { maxAge: _maxAge, expires: _expires, ...sessionOnly } = base;
  void _maxAge;
  void _expires;
  return sessionOnly;
}

export async function createClient(rememberOverride?: boolean) {
  const { url, key } = getPublicSupabaseConfig();
  const cookieStore = await cookies();
  const remember =
    rememberOverride !== undefined
      ? rememberOverride
      : cookieStore.get(REMEMBER_COOKIE)?.value === "1";

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(
              name,
              value,
              applyRememberLifetime(options, remember)
            );
          }
        } catch {
          // Called from a Server Component — middleware handles cookie refresh.
        }
      },
    },
  });
}
