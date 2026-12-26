import React from "react";

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

export function Logo({
  size = 36,
  showWordmark = true,
  showTagline = false,
  className = "",
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient
            id="sf-logo-bg"
            x1="0"
            y1="0"
            x2="64"
            y2="64"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#3730A3" />
          </linearGradient>
          <linearGradient
            id="sf-logo-flame"
            x1="44"
            y1="12"
            x2="44"
            y2="44"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="55%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#sf-logo-bg)" />
        {/* Checklist mark */}
        <path
          d="M15.5 24.5L19.2 28.2L26.5 20.5"
          stroke="#FFFFFF"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="15.5"
          y1="36"
          x2="28"
          y2="36"
          stroke="#C7D2FE"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1="15.5"
          y1="45"
          x2="25.5"
          y2="45"
          stroke="#C7D2FE"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Streak flame */}
        <path
          d="M41.5 14C41.5 14 49.5 22.2 49.5 31C49.5 38.2 44.6 44 38.5 44C32.4 44 28.5 39.2 28.5 33.4C28.5 28.4 32 25.1 33.4 23.6C33.1 26.8 34.8 29.2 36.8 29.2C36.8 24.4 38.8 18.8 41.5 14Z"
          fill="url(#sf-logo-flame)"
        />
        <path
          d="M39.5 29.5C39.5 29.5 43.2 33 43.2 36.8C43.2 39.5 41.2 41.6 38.6 41.6C36 41.6 34.2 39.6 34.2 37.2C34.2 34.7 36.5 32.8 39.5 29.5Z"
          fill="#FEF3C7"
        />
      </svg>
      {showWordmark && (
        <span className="flex flex-col leading-tight">
          <span className="text-lg font-semibold tracking-tight text-fg">
            Streak<span className="text-accent">Flow</span>
          </span>
          {showTagline && (
            <span className="text-xs text-muted">
              Your tasks. Your streaks. Your progress.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
