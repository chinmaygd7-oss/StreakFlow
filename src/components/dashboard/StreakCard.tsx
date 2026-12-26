"use client";

import React from "react";
import { Check, Flame, Minus, X } from "lucide-react";
import type { DayStatus, EnrichedTask } from "@/types/database";

function getDayCellMeta(status: DayStatus): {
  classes: string;
  title: string;
  icon: React.ReactNode;
} {
  switch (status) {
    case "completed":
      return {
        classes: "bg-streak text-white border-streak shadow-sm",
        title: "Completed",
        icon: <Check className="h-3.5 w-3.5 stroke-[2.6]" aria-hidden="true" />,
      };
    case "missed":
      return {
        classes: "bg-danger-soft text-danger border-danger/30",
        title: "Missed",
        icon: <X className="h-3 w-3 stroke-[2.4]" aria-hidden="true" />,
      };
    case "pending_today":
      return {
        classes: "bg-accent-soft text-accent border-accent ring-2 ring-accent/25",
        title: "Pending today",
        icon: <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />,
      };
    case "upcoming":
      return {
        classes: "bg-surface text-muted/60 border-border border-dashed",
        title: "Upcoming",
        icon: <span className="h-1.5 w-1.5 rounded-full bg-muted/40" aria-hidden="true" />,
      };
    case "not_tracked":
    default:
      return {
        classes: "bg-transparent text-muted/50 border-border/60",
        title: "Not tracked yet",
        icon: <Minus className="h-3 w-3" aria-hidden="true" />,
      };
  }
}

export function StreakCard({ task }: { task: EnrichedTask }) {
  const streakLabel =
    task.currentStreak === 1 ? "1-day streak" : `${task.currentStreak}-day streak`;
  const bestLabel =
    task.bestStreak === 1 ? "Best streak: 1 day" : `Best streak: ${task.bestStreak} days`;

  return (
    <article className="rounded-2xl border border-border bg-card p-4 transition-colors sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-fg">{task.name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-streak">
            <Flame className="h-4 w-4 shrink-0 fill-streak/20" aria-hidden="true" />
            <span>{streakLabel}</span>
          </p>
        </div>

        <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
          {bestLabel}
        </span>
      </div>

      {/* Mon–Sun weekly completion strip */}
      <div
        role="list"
        aria-label={`Weekly history for ${task.name}`}
        className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2"
      >
        {task.weekHistory.map((day) => {
          const meta = getDayCellMeta(day.status);
          return (
            <div
              key={day.date}
              role="listitem"
              aria-label={`${day.label}: ${meta.title}`}
              title={`${day.label} (${day.date}) — ${meta.title}`}
              className="flex flex-col items-center gap-1.5"
            >
              <span
                className={`text-[11px] font-medium ${
                  day.isToday ? "text-accent" : "text-muted"
                }`}
              >
                {day.label}
              </span>
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors sm:h-9 sm:w-9 ${meta.classes}`}
              >
                {meta.icon}
              </span>
            </div>
          );
        })}
      </div>
    </article>
  );
}
