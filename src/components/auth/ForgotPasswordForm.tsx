"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { requestOtpAction } from "@/app/actions/auth";
import { VerifyForm } from "./VerifyForm";
import { maskEmail } from "@/lib/validation";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleRequestCode = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await requestOtpAction({
        email,
        purpose: "recovery",
      });

      if (!res.ok) {
        setError(res.error ?? "Could not send recovery code.");
        return;
      }

      setEmail(res.data?.email ?? email.trim().toLowerCase());
      setStep("code");
      router.refresh();
    });
  };

  if (step === "code") {
    return (
      <div className="space-y-4">
        <p className="text-center text-sm text-muted">
          Enter the 6-digit code sent to <strong className="text-fg">{maskEmail(email)}</strong>.
        </p>
        <VerifyForm email={email} purpose="recovery" />
      </div>
    );
  }

  return (
    <form onSubmit={handleRequestCode} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="forgot-email" className="block text-sm font-medium text-fg">
          Registered email address
        </label>
        <input
          id="forgot-email"
          name="email"
          type="email"
          required
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="done"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isPending}
          className="h-11 w-full rounded-2xl border border-border bg-surface px-4 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Send Recovery Code
      </button>
    </form>
  );
}
