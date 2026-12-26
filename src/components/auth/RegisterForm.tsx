"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { registerAction } from "@/app/actions/auth";

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setFieldErrors({
        password: "Use at least 8 characters with both a letter and a number.",
      });
      return;
    }

    if (password !== confirmPassword) {
      setFieldErrors({ confirmPassword: "Passwords do not match." });
      return;
    }

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    startTransition(async () => {
      const res = await registerAction({
        fullName,
        email,
        password,
        confirmPassword,
        timezone: tz,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not create your account.");
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        return;
      }

      const targetEmail = res.data?.email ?? email.trim().toLowerCase();
      router.push(`/verify?purpose=signup&email=${encodeURIComponent(targetEmail)}`);
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="register-name" className="block text-sm font-medium text-fg">
          Full name
        </label>
        <input
          id="register-name"
          name="fullName"
          type="text"
          required
          maxLength={80}
          autoComplete="name"
          enterKeyHint="next"
          placeholder="Your name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={isPending}
          aria-invalid={fieldErrors.fullName ? "true" : "false"}
          aria-describedby={fieldErrors.fullName ? "register-name-error" : undefined}
          className="h-11 w-full rounded-2xl border border-border bg-surface px-4 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
        />
        {fieldErrors.fullName && (
          <p id="register-name-error" className="text-xs text-danger">
            {fieldErrors.fullName}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="register-email" className="block text-sm font-medium text-fg">
          Email address
        </label>
        <input
          id="register-email"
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
          aria-invalid={fieldErrors.email ? "true" : "false"}
          aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
          className="h-11 w-full rounded-2xl border border-border bg-surface px-4 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
        />
        {fieldErrors.email && (
          <p id="register-email-error" className="text-xs text-danger">
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="register-password" className="block text-sm font-medium text-fg">
          Password
        </label>
        <div className="relative">
          <input
            id="register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            enterKeyHint="next"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isPending}
            aria-invalid={fieldErrors.password ? "true" : "false"}
            aria-describedby="register-password-hint"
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
        <p
          id="register-password-hint"
          className={`text-xs ${fieldErrors.password ? "text-danger" : "text-muted"}`}
        >
          {fieldErrors.password ?? "Use at least 8 characters with a letter and a number."}
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="register-confirm" className="block text-sm font-medium text-fg">
          Confirm password
        </label>
        <div className="relative">
          <input
            id="register-confirm"
            name="confirmPassword"
            type={showConfirm ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            enterKeyHint="done"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={isPending}
            aria-invalid={fieldErrors.confirmPassword ? "true" : "false"}
            aria-describedby={
              fieldErrors.confirmPassword ? "register-confirm-error" : undefined
            }
            className="h-11 w-full rounded-2xl border border-border bg-surface pl-4 pr-12 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
          />
          <button
            type="button"
            onClick={() => setShowConfirm((prev) => !prev)}
            aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-2xl text-muted hover:text-fg"
          >
            {showConfirm ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {fieldErrors.confirmPassword && (
          <p id="register-confirm-error" className="text-xs text-danger">
            {fieldErrors.confirmPassword}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Register
      </button>
    </form>
  );
}
