import crypto from "node:crypto";

export function hashEmail(email: string): string {
  return crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
}

function getSigningSecret(): string {
  return (
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  );
}

/**
 * Signs a short-lived recovery-verified token stored in an httpOnly cookie
 * so /reset-password is only reachable after verifying a recovery OTP.
 */
export function signRecoveryToken(userId: string, ttlSeconds = 600): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("Server signing secret is not configured.");
  }
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${userId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`recovery:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyRecoveryToken(token: string | undefined, expectedUserId: string): boolean {
  if (!token || !expectedUserId) return false;
  const secret = getSigningSecret();
  if (!secret) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== expectedUserId) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`recovery:${uid}.${expStr}`)
    .digest("base64url");

  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

export function safeCompareSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
