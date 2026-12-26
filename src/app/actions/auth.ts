"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/env";
import {
  checkCanSendOtp,
  checkCanVerifyOtp,
  clearOtpAttempts,
  recordFailedOtpAttempt,
  recordOtpSent,
} from "@/lib/auth-attempts";
import { signRecoveryToken, verifyRecoveryToken } from "@/lib/crypto";
import {
  RECOVERY_COOKIE,
  RECOVERY_MAX_AGE_SECONDS,
  REMEMBER_COOKIE,
  REMEMBER_MAX_AGE_SECONDS,
  isSecureCookieEnv,
} from "@/lib/cookies";
import {
  loginPasswordSchema,
  registerSchema,
  requestOtpSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from "@/lib/validation";
import { normalizeTimeZone } from "@/lib/dates";
import type { ActionResult, OtpPurpose } from "@/types/database";

const NEUTRAL_SIGNUP_MESSAGE =
  "If this email can be registered, we have sent a 6-digit verification code. Check your inbox and spam folder.";
const NEUTRAL_OTP_MESSAGE =
  "If an account matches that email address, we have sent a 6-digit code. It expires in 10 minutes.";
const RATE_LIMIT_MESSAGE = "Too many requests, try again later.";

function isRateLimitError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("rate limit") ||
    lower.includes("too many") ||
    lower.includes("over_email_send_rate_limit")
  );
}

async function setRememberCookie(remember: boolean) {
  const cookieStore = await cookies();
  const secure = isSecureCookieEnv();
  if (remember) {
    cookieStore.set(REMEMBER_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: REMEMBER_MAX_AGE_SECONDS,
    });
  } else {
    cookieStore.set(REMEMBER_COOKIE, "0", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
    });
  }
}

export async function registerAction(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  timezone?: string;
}): Promise<ActionResult<{ email: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Authentication service is not configured yet." };
  }

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }

  const { fullName, email, password, timezone } = parsed.data;
  const tz = normalizeTimeZone(timezone);

  if (isSupabaseAdminConfigured()) {
    const cooldown = await checkCanSendOtp(email, "signup");
    if (!cooldown.allowed && cooldown.reason === "cooldown") {
      return {
        ok: true,
        message: NEUTRAL_SIGNUP_MESSAGE,
        data: { email },
      };
    }
  }

  try {
    const supabase = await createClient(false);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          timezone: tz,
        },
      },
    });

    if (error) {
      if (isRateLimitError(error.message)) {
        return { ok: false, error: RATE_LIMIT_MESSAGE };
      }
      // D-09: never reveal whether the email already exists
      return {
        ok: true,
        message: NEUTRAL_SIGNUP_MESSAGE,
        data: { email },
      };
    }

    // Supabase returns empty identities when email already exists with enumeration protection
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        ok: true,
        message: NEUTRAL_SIGNUP_MESSAGE,
        data: { email },
      };
    }

    if (isSupabaseAdminConfigured()) {
      await recordOtpSent(email, "signup");
    }

    return {
      ok: true,
      message: NEUTRAL_SIGNUP_MESSAGE,
      data: { email },
    };
  } catch {
    return { ok: false, error: "Could not complete registration. Please try again." };
  }
}

export async function loginWithPasswordAction(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<ActionResult<{ needsVerification?: boolean; email?: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Authentication service is not configured yet." };
  }

  const parsed = loginPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please enter a valid email address and password." };
  }

  const { email, password, rememberMe } = parsed.data;

  try {
    await setRememberCookie(rememberMe);
    const supabase = await createClient(rememberMe);
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      const msg = error.message.toLowerCase();
      if (isRateLimitError(msg)) {
        return { ok: false, error: RATE_LIMIT_MESSAGE };
      }
      if (msg.includes("email not confirmed")) {
        // Send a fresh verification code if allowed
        const canSend = isSupabaseAdminConfigured()
          ? (await checkCanSendOtp(email, "signup")).allowed
          : true;
        if (canSend) {
          await supabase.auth.resend({ type: "signup", email });
          if (isSupabaseAdminConfigured()) {
            await recordOtpSent(email, "signup");
          }
        }
        return {
          ok: false,
          error: "Please verify your email first. We have sent you a fresh 6-digit code.",
          data: { needsVerification: true, email },
        };
      }
      // Generic error (no user enumeration)
      return { ok: false, error: "Invalid email or password." };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to sign in right now. Please try again." };
  }
}

export async function requestOtpAction(input: {
  email: string;
  purpose: OtpPurpose;
  rememberMe?: boolean;
}): Promise<ActionResult<{ email: string; cooldownSeconds: number }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Authentication service is not configured yet." };
  }

  const parsed = requestOtpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const { email, purpose, rememberMe } = parsed.data;

  if (isSupabaseAdminConfigured()) {
    const check = await checkCanSendOtp(email, purpose);
    if (!check.allowed && check.reason === "cooldown") {
      return {
        ok: false,
        error: `Please wait ${check.retryAfterSeconds}s before requesting another code.`,
      };
    }
  }

  if (purpose === "login" && rememberMe !== undefined) {
    await setRememberCookie(rememberMe);
  }

  try {
    const supabase = await createClient(rememberMe ?? false);
    let sendError: { message: string } | null = null;

    if (purpose === "login") {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      sendError = error;
    } else if (purpose === "recovery") {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      sendError = error;
    } else {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
      });
      sendError = error;
    }

    if (sendError && isRateLimitError(sendError.message)) {
      return { ok: false, error: RATE_LIMIT_MESSAGE };
    }

    if (isSupabaseAdminConfigured()) {
      await recordOtpSent(email, purpose);
    }

    return {
      ok: true,
      message: NEUTRAL_OTP_MESSAGE,
      data: { email, cooldownSeconds: 60 },
    };
  } catch {
    return { ok: false, error: "Could not send a verification code right now." };
  }
}

export async function verifyOtpAction(input: {
  email: string;
  code: string;
  purpose: OtpPurpose;
  rememberMe?: boolean;
}): Promise<ActionResult<{ attemptsLeft?: number; nextPath: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Authentication service is not configured yet." };
  }

  const parsed = verifyOtpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please enter the complete 6-digit code." };
  }

  const { email, code, purpose, rememberMe } = parsed.data;

  if (isSupabaseAdminConfigured()) {
    const attemptCheck = await checkCanVerifyOtp(email, purpose);
    if (!attemptCheck.allowed) {
      if (attemptCheck.reason === "expired") {
        return {
          ok: false,
          error: "This code has expired. Please request a new code.",
          data: { attemptsLeft: 0, nextPath: "" },
        };
      }
      return {
        ok: false,
        error: "Too many wrong attempts. Please request a new code.",
        data: { attemptsLeft: 0, nextPath: "" },
      };
    }
  }

  try {
    const remember = rememberMe ?? false;
    if (purpose !== "recovery") {
      await setRememberCookie(remember);
    }

    const supabase = await createClient(purpose === "recovery" ? false : remember);
    const otpType =
      purpose === "signup" ? "signup" : purpose === "recovery" ? "recovery" : "email";

    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: otpType,
    });

    if (error || !data.user) {
      let attemptsLeft: number | undefined;
      if (isSupabaseAdminConfigured()) {
        attemptsLeft = await recordFailedOtpAttempt(email, purpose);
      }

      if (error && isRateLimitError(error.message)) {
        return { ok: false, error: RATE_LIMIT_MESSAGE };
      }

      if (attemptsLeft === 0) {
        return {
          ok: false,
          error: "Too many wrong attempts. Please request a new code.",
          data: { attemptsLeft: 0, nextPath: "" },
        };
      }

      const suffix =
        attemptsLeft !== undefined
          ? ` ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} remaining.`
          : "";
      return {
        ok: false,
        error: `Invalid or expired code.${suffix}`,
        data: { attemptsLeft, nextPath: "" },
      };
    }

    if (isSupabaseAdminConfigured()) {
      await clearOtpAttempts(email, purpose);
    }

    // Ensure profile row exists in case trigger ran earlier or was delayed
    const fullNameFromMeta =
      typeof data.user.user_metadata?.full_name === "string"
        ? data.user.user_metadata.full_name.trim().slice(0, 80)
        : email.split("@")[0]?.slice(0, 80) || "User";

    await supabase.from("profiles").upsert(
      {
        user_id: data.user.id,
        full_name: fullNameFromMeta,
        email: email.toLowerCase(),
      },
      { onConflict: "user_id", ignoreDuplicates: true }
    );

    if (purpose === "recovery") {
      const token = signRecoveryToken(data.user.id, RECOVERY_MAX_AGE_SECONDS);
      const cookieStore = await cookies();
      cookieStore.set(RECOVERY_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureCookieEnv(),
        path: "/",
        maxAge: RECOVERY_MAX_AGE_SECONDS,
      });

      return {
        ok: true,
        message: "Code verified. Choose a new password.",
        data: { nextPath: "/reset-password" },
      };
    }

    return {
      ok: true,
      message: "Verified! Opening your dashboard...",
      data: { nextPath: "/app" },
    };
  } catch {
    return { ok: false, error: "Verification failed. Please try again." };
  }
}

export async function resetPasswordAction(input: {
  password: string;
  confirmPassword: string;
}): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Authentication service is not configured yet." };
  }

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please check your new password.", fieldErrors };
  }

  try {
    const cookieStore = await cookies();
    const recoveryToken = cookieStore.get(RECOVERY_COOKIE)?.value;
    const supabase = await createClient(false);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user || !verifyRecoveryToken(recoveryToken, user.id)) {
      return {
        ok: false,
        error: "Your recovery session has expired. Please request a new reset code.",
      };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (updateError) {
      return { ok: false, error: "Could not update your password. Please try again." };
    }

    // AUTH-13: Sign out EVERY existing session
    if (isSupabaseAdminConfigured()) {
      const admin = createAdminClient();
      await admin.auth.admin.signOut(user.id, "global").catch(() => {});
    }
    await supabase.auth.signOut({ scope: "global" });

    cookieStore.delete(RECOVERY_COOKIE);
    cookieStore.delete(REMEMBER_COOKIE);

    return {
      ok: true,
      message: "Your password has been reset. Please log in with your new password.",
    };
  } catch {
    return { ok: false, error: "Could not reset password. Please try again." };
  }
}

export async function logoutAction(pushEndpoint?: string | null): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: true };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // AUTH-15: Remove this browser's push subscription; keep all user data intact
    if (user && pushEndpoint) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .eq("user_id", user.id)
        .eq("endpoint", pushEndpoint);
    }

    await supabase.auth.signOut({ scope: "local" });

    const cookieStore = await cookies();
    cookieStore.delete(REMEMBER_COOKIE);
    cookieStore.delete(RECOVERY_COOKIE);

    return { ok: true };
  } catch {
    return { ok: false, error: "Could not sign out. Please try again." };
  }
}
