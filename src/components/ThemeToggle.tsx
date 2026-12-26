"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      title="Switch light / dark theme"
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-fg transition-colors hover:bg-card-hover active:scale-95 ${className}`}
    >
      <span className="theme-icon-sun items-center justify-center" aria-hidden="true">
        <Sun className="h-5 w-5 text-streak" />
      </span>
      <span className="theme-icon-moon items-center justify-center" aria-hidden="true">
        <Moon className="h-5 w-5 text-accent" />
      </span>
    </button>
  );
}
