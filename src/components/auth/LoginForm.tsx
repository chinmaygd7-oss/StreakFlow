"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { loginWithPasswordAction, requestOtpAction } from "@/app/actions/auth";

export function LoginForm({ resetSuccess = false }: { resetSuccess?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePasswordSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await loginWithPasswordAction({
        email,
        password,
        rememberMe,
      });

      if (!res.ok) {
        if (res.data?.needsVerification && res.data.email) {
          router.push(
            `/verify?purpose=signup&email=${encodeURIComponent(res.data.email)}&notice=unverified`
          );
          return;
        }
        setError(res.error ?? "Invalid email or password.");
        return;
      }

      router.replace("/app");
      router.refresh();
    });
  };

  const handleOtpSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await requestOtpAction({
        email,
        purpose: "login",
        rememberMe,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not send login code.");
        return;
      }

      router.push(
        `/verify?purpose=login&email=${encodeURIComponent(res.data?.email ?? email)}&remember=${rememberMe ? "1" : "0"}`
      );
    });
  };

  return (
    <div className="space-y-5">
      {resetSuccess && (
        <div
          role="status"
          className="rounded-2xl border border-success/30 bg-success-soft px-4 py-3 text-sm text-fg"
        >
          Your password has been reset. Log in with your new password.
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

      {mode === "password" ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-sm font-medium text-fg">
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isPending}
              className="h-11 w-full rounded-2xl border border-border bg-surface px-4 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-sm font-medium text-fg">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-accent underline-offset-4 hover:underline"
              >
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                enterKeyHint="done"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isPending}
                className="h-11 w-full rounded-2xl border border-border bg-surface pl-4 pr-12 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-2xl text-muted hover:text-fg"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={isPending}
              className="sf-checkbox h-4 w-4 rounded"
            />
            <span>Remember me for 30 days</span>
          </label>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Login
          </button>

          <div className="relative py-1 text-center text-xs text-muted">
            <span className="bg-card px-3">or</span>
            <div aria-hidden="true" className="absolute inset-x-0 top-1/2 -z-10 border-t border-border" />
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setMode("otp");
            }}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-semibold text-fg transition-colors hover:bg-card-hover disabled:opacity-60"
          >
            <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
            Login with Email OTP
          </button>
        </form>
      ) : (
        <form onSubmit={handleOtpSubmit} className="space-y-4">
          <p className="text-sm text-muted">
            We will email a 6-digit one-time code to your registered address. This never creates a new account.
          </p>

          <div className="space-y-1.5">
            <label htmlFor="otp-email" className="block text-sm font-medium text-fg">
              Registered email address
            </label>
            <input
              id="otp-email"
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

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={isPending}
              className="sf-checkbox h-4 w-4 rounded"
            />
            <span>Remember me for 30 days</span>
          </label>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Send Login Code
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setMode("password");
            }}
            className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border bg-surface px-5 text-sm font-medium text-fg transition-colors hover:bg-card-hover"
          >
            Use Password Instead
          </button>
        </form>
      )}
    </div>
  );
}
