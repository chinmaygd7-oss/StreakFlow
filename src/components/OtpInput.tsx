"use client";

import React, { useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  idPrefix?: string;
}

const LENGTH = 6;

export function OtpInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
  idPrefix = "otp-digit",
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "");

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, idx));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const updateAt = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    // Handle multi-digit paste or OS autofill into one box
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && index + i < LENGTH; i++) {
        next[index + i] = cleaned[i];
      }
      onChange(next.join("").slice(0, LENGTH));
      focusIndex(Math.min(LENGTH - 1, index + cleaned.length));
      return;
    }

    const next = [...digits];
    next[index] = cleaned[0];
    onChange(next.join(""));
    if (index < LENGTH - 1) {
      focusIndex(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
        e.preventDefault();
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = "";
        onChange(next.join(""));
        focusIndex(index - 1);
        e.preventDefault();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      focusIndex(index - 1);
      e.preventDefault();
    } else if (e.key === "ArrowRight" && index < LENGTH - 1) {
      focusIndex(index + 1);
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    focusIndex(Math.min(LENGTH - 1, pasted.length));
  };

  return (
    <div
      role="group"
      aria-label="6-digit verification code"
      className="flex items-center justify-center gap-2 sm:gap-2.5"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          id={`${idPrefix}-${index}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1} of ${LENGTH}`}
          aria-invalid={hasError ? "true" : "false"}
          disabled={disabled}
          value={digit}
          autoFocus={index === 0}
          enterKeyHint={index === LENGTH - 1 ? "done" : "next"}
          onChange={(e) => updateAt(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={`h-13 w-11 rounded-2xl border bg-surface text-center text-xl font-semibold tabular-nums text-fg transition-colors focus:border-accent sm:h-14 sm:w-12 ${
            hasError ? "border-danger" : "border-border"
          } disabled:opacity-50`}
        />
      ))}
    </div>
  );
}
