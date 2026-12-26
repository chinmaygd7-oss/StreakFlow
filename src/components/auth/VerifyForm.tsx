"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { requestOtpAction, verifyOtpAction } from "@/app/actions/auth";
import { OtpInput } from "@/components/OtpInput";
import type { OtpPurpose } from "@/types/database";

interface VerifyFormProps {
  email: string;
  purpose: OtpPurpose;
  rememberMe?: boolean;
  unverifiedNotice?: boolean;
}

export function VerifyForm({
  email,
  purpose,
  rememberMe = false,
  unverifiedNotice = false,
}: VerifyFormProps) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [countdown, setCountdown] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(
    unverifiedNotice
      ? "Your email is not verified yet. We sent you a fresh 6-digit code."
      : "A 6-digit verification code expires after 10 minutes."
  );
  const [lockedOut, setLockedOut] = useState(false);
  const [isVerifying, startVerify] = useTransition();
  const [isResending, startResend] = useTransition();

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (code.length !== 6) {
      setError("Please enter all 6 digits of the code.");
      return;
    }

    startVerify(async () => {
      const res = await verifyOtpAction({
        email,
        code,
        purpose,
        rememberMe,
      });

      if (!res.ok) {
        setError(res.error ?? "Invalid or expired code.");
        if (res.data?.attemptsLeft === 0) {
          setLockedOut(true);
        }
        return;
      }

      setStatus(res.message ?? "Verified!");
      router.replace(res.data?.nextPath || "/app");
      router.refresh();
    });
  };

  const handleResend = () => {
    setError(null);
    startResend(async () => {
      const res = await requestOtpAction({
        email,
        purpose,
        rememberMe,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not resend code.");
        return;
      }

      setCode("");
      setLockedOut(false);
      setCountdown(res.data?.cooldownSeconds ?? 60);
      setStatus("If eligible, a new 6-digit code has been sent. Previous codes no longer work.");
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {status && !error && (
        <div
          role="status"
          className="rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3 text-sm text-fg"
        >
          {status}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <OtpInput
        value={code}
        onChange={(next) => {
          setCode(next);
          if (error) setError(null);
        }}
        disabled={isVerifying || lockedOut}
        hasError={Boolean(error)}
      />

      <button
        type="submit"
        disabled={isVerifying || lockedOut || code.length !== 6}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {isVerifying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Verify OTP
      </button>

      <div className="flex flex-col items-center gap-3 pt-1 text-center">
        <button
          type="button"
          onClick={handleResend}
          disabled={countdown > 0 || isResending}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-accent transition-colors hover:bg-accent-soft disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent"
        >
          {isResending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {countdown > 0 ? `Resend OTP in ${countdown}s` : "Resend OTP"}
        </button>

        {purpose === "signup" && (
          <p className="text-xs leading-relaxed text-muted">
            No code? You may already have an account. Try{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              logging in
            </Link>{" "}
            or{" "}
            <Link
              href="/forgot-password"
              className="font-medium text-accent hover:underline"
            >
              resetting your password
            </Link>
            .
          </p>
        )}
      </div>
    </form>
  );
}
