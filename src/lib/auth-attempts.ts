import { hashEmail } from "./crypto";
import { createAdminClient } from "./supabase/admin";
import type { OtpPurpose } from "@/types/database";

export const MAX_OTP_ATTEMPTS = 5;
export const OTP_EXPIRY_SECONDS = 600; // 10 minutes
export const RESEND_COOLDOWN_SECONDS = 60;

interface AttemptRow {
  email_hash: string;
  purpose: OtpPurpose;
  attempts: number;
  sent_at: string;
}

export interface AttemptCheckResult {
  allowed: boolean;
  reason?: "expired" | "max_attempts" | "cooldown";
  attemptsLeft?: number;
  retryAfterSeconds?: number;
}

/**
 * Checks whether a new OTP email can be sent (60s resend cooldown).
 */
export async function checkCanSendOtp(
  email: string,
  purpose: OtpPurpose
): Promise<AttemptCheckResult> {
  const admin = createAdminClient();
  const emailHash = hashEmail(email);

  const { data } = await admin
    .from("auth_attempts")
    .select("email_hash, purpose, attempts, sent_at")
    .eq("email_hash", emailHash)
    .eq("purpose", purpose)
    .maybeSingle<AttemptRow>();

  if (!data) {
    return { allowed: true };
  }

  const elapsedSec = Math.floor((Date.now() - new Date(data.sent_at).getTime()) / 1000);
  if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
    return {
      allowed: false,
      reason: "cooldown",
      retryAfterSeconds: Math.max(1, RESEND_COOLDOWN_SECONDS - elapsedSec),
    };
  }

  return { allowed: true };
}

/**
 * Records that a fresh code was issued — resets attempt counter to 0 and updates sent_at.
 */
export async function recordOtpSent(email: string, purpose: OtpPurpose): Promise<void> {
  const admin = createAdminClient();
  const emailHash = hashEmail(email);
  const nowIso = new Date().toISOString();

  await admin.from("auth_attempts").upsert(
    {
      email_hash: emailHash,
      purpose,
      attempts: 0,
      sent_at: nowIso,
      updated_at: nowIso,
    },
    { onConflict: "email_hash,purpose" }
  );
}

/**
 * Validates whether the current OTP attempt is allowed under the
 * 10-minute expiry window and 5-attempt limit.
 */
export async function checkCanVerifyOtp(
  email: string,
  purpose: OtpPurpose
): Promise<AttemptCheckResult> {
  const admin = createAdminClient();
  const emailHash = hashEmail(email);

  const { data } = await admin
    .from("auth_attempts")
    .select("email_hash, purpose, attempts, sent_at")
    .eq("email_hash", emailHash)
    .eq("purpose", purpose)
    .maybeSingle<AttemptRow>();

  if (!data) {
    return { allowed: true, attemptsLeft: MAX_OTP_ATTEMPTS };
  }

  const elapsedSec = Math.floor((Date.now() - new Date(data.sent_at).getTime()) / 1000);
  if (elapsedSec > OTP_EXPIRY_SECONDS) {
    return { allowed: false, reason: "expired", attemptsLeft: 0 };
  }

  if (data.attempts >= MAX_OTP_ATTEMPTS) {
    return { allowed: false, reason: "max_attempts", attemptsLeft: 0 };
  }

  return {
    allowed: true,
    attemptsLeft: Math.max(0, MAX_OTP_ATTEMPTS - data.attempts),
  };
}

/**
 * Increments failed verification attempts and returns how many remain.
 */
export async function recordFailedOtpAttempt(
  email: string,
  purpose: OtpPurpose
): Promise<number> {
  const admin = createAdminClient();
  const emailHash = hashEmail(email);

  const { data } = await admin
    .from("auth_attempts")
    .select("attempts, sent_at")
    .eq("email_hash", emailHash)
    .eq("purpose", purpose)
    .maybeSingle<{ attempts: number; sent_at: string }>();

  const nextAttempts = (data?.attempts ?? 0) + 1;
  const nowIso = new Date().toISOString();

  await admin.from("auth_attempts").upsert(
    {
      email_hash: emailHash,
      purpose,
      attempts: nextAttempts,
      sent_at: data?.sent_at ?? nowIso,
      updated_at: nowIso,
    },
    { onConflict: "email_hash,purpose" }
  );

  return Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
}

/** Clears attempt state once verification succeeds. */
export async function clearOtpAttempts(email: string, purpose: OtpPurpose): Promise<void> {
  const admin = createAdminClient();
  const emailHash = hashEmail(email);
  await admin
    .from("auth_attempts")
    .delete()
    .eq("email_hash", emailHash)
    .eq("purpose", purpose);
}
