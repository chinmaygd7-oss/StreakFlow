"use client";

import React from "react";
import { motion } from "framer-motion";
import { Bell, Flame, Pencil, Repeat, Trash2 } from "lucide-react";
import { formatTimeLabel } from "@/lib/dates";
import type { EnrichedTask } from "@/types/database";

interface TaskCardProps {
  task: EnrichedTask;
  highlighted?: boolean;
  onToggleComplete: (task: EnrichedTask) => void;
  onEdit: (task: EnrichedTask) => void;
  onDelete: (task: EnrichedTask) => void;
}

function getReminderSummary(task: EnrichedTask): string | null {
  const rem = task.reminder;
  if (!rem || !rem.enabled) return null;

  if (rem.type === "daily" && rem.daily_time) {
    return `Daily · ${formatTimeLabel(rem.daily_time)}`;
  }

  if (rem.type === "timer" && rem.scheduled_at) {
    const dt = new Date(rem.scheduled_at);
    if (Number.isNaN(dt.getTime())) return "Timer reminder";
    const label = new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(dt);
    return `Timer · ${label}`;
  }

  if (rem.type === "datetime" && rem.scheduled_at) {
    const dt = new Date(rem.scheduled_at);
    if (Number.isNaN(dt.getTime())) return "Scheduled reminder";
    const label = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(dt);
    return label;
  }

  return null;
}

export function TaskCard({
  task,
  highlighted = false,
  onToggleComplete,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const reminderText = getReminderSummary(task);
  const done = task.completedToday;

  return (
    <motion.article
      layout
      id={`task-${task.id}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`group flex items-center gap-2 rounded-2xl border bg-card px-2.5 py-2 transition-colors hover:bg-card-hover sm:gap-3 sm:px-3.5 sm:py-2.5 ${
        highlighted ? "task-highlight border-streak" : "border-border"
      } ${done ? "opacity-75" : ""}`}
    >
      {/* Accessible 44x44 touch-target checkbox */}
      <label className="relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={done}
          onChange={() => onToggleComplete(task)}
          aria-label={
            done ? `Mark "${task.name}" as incomplete` : `Mark "${task.name}" as completed`
          }
          className="sf-checkbox h-5 w-5 cursor-pointer rounded-md"
        />
      </label>

      <div className="min-w-0 flex-1 py-1">
        <p
          className={`break-words text-sm font-medium leading-snug sm:text-[15px] ${
            done ? "text-muted line-through" : "text-fg"
          }`}
        >
          {task.name}
        </p>

        {(task.is_repetitive || reminderText) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
            {task.is_repetitive && (
              <span className="inline-flex items-center gap-1 font-medium text-streak">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                Daily
                {task.currentStreak > 0 && (
                  <span className="ml-0.5 inline-flex items-center gap-0.5 tabular-nums">
                    <Flame className="h-3 w-3 fill-streak/25" aria-hidden="true" />
                    {task.currentStreak}
                  </span>
                )}
              </span>
            )}
            {reminderText && (
              <span className="inline-flex items-center gap-1 text-accent">
                <Bell className="h-3 w-3" aria-hidden="true" />
                {reminderText}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => onEdit(task)}
          aria-label={`Edit "${task.name}"`}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-accent sm:h-11 sm:w-11"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(task)}
          aria-label={`Delete "${task.name}"`}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-danger sm:h-11 sm:w-11"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </motion.article>
  );
}
