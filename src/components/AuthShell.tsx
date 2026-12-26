"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

interface AuthShellProps {
  title: string;
  subtitle?: string;
  supabaseConfigured?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  supabaseConfigured = true,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-bg text-fg">
      {/* Subtle decorative radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-72 overflow-hidden"
      >
        <div className="mx-auto h-full max-w-2xl rounded-full bg-accent/10 blur-3xl" />
      </div>

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/login"
          className="rounded-xl focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Logo size={34} showWordmark />
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-10 pt-2 sm:px-0">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="w-full"
        >
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
            )}
          </div>

          {!supabaseConfigured && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-2xl border border-streak/30 bg-streak-soft p-4 text-sm text-fg"
            >
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-streak"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Backend configuration required</p>
                <p className="mt-1 text-xs text-muted leading-relaxed">
                  Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>,
                  and <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> to your
                  environment to enable live accounts, email OTPs, and persistent tasks.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--sf-shadow)] sm:p-7">
            {children}
          </div>

          {footer && (
            <div className="mt-5 text-center text-sm text-muted">{footer}</div>
          )}

          <p className="mt-8 text-center text-xs text-muted">
            Your tasks. Your streaks. Your progress.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
