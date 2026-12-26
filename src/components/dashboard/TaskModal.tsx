"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarClock, Clock, Loader2, Repeat, X } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import type { EnrichedTask, ReminderType } from "@/types/database";

export interface TaskModalSubmitValues {
  id?: string;
  name: string;
  isRepetitive: boolean;
  reminderEnabled: boolean;
  reminderType: ReminderType | null;
  timerHours: number;
  timerMinutes: number;
  scheduledLocalDateTime: string | null;
  dailyTime: string | null;
}

interface TaskModalProps {
  open: boolean;
  editingTask: EnrichedTask | null;
  isSaving: boolean;
  onClose: () => void;
  onSave: (values: TaskModalSubmitValues) => Promise<string | null>;
}

function toLocalDateTimeInputValue(isoString: string | null | undefined): string {
  if (!isoString) {
    const soon = new Date(Date.now() + 60 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`;
  }
  const d = new Date(isoString);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TaskModal({
  open,
  editingTask,
  isSaving,
  onClose,
  onSave,
}: TaskModalProps) {
  const [name, setName] = useState("");
  const [isRepetitive, setIsRepetitive] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderType, setReminderType] = useState<ReminderType>("timer");
  const [timerHours, setTimerHours] = useState(0);
  const [timerMinutes, setTimerMinutes] = useState(30);
  const [scheduledLocalDateTime, setScheduledLocalDateTime] = useState("");
  const [dailyTime, setDailyTime] = useState("20:00");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingTask) {
      setName(editingTask.name);
      setIsRepetitive(editingTask.is_repetitive);
      const rem = editingTask.reminder;
      if (rem && rem.enabled) {
        setReminderEnabled(true);
        setReminderType(rem.type);
        const totalMins = rem.timer_minutes ?? 30;
        setTimerHours(Math.floor(totalMins / 60));
        setTimerMinutes(totalMins % 60);
        setScheduledLocalDateTime(toLocalDateTimeInputValue(rem.scheduled_at));
        setDailyTime(rem.daily_time ? rem.daily_time.slice(0, 5) : "20:00");
      } else {
        setReminderEnabled(false);
        setReminderType(editingTask.is_repetitive ? "daily" : "timer");
        setTimerHours(0);
        setTimerMinutes(30);
        setScheduledLocalDateTime(toLocalDateTimeInputValue(null));
        setDailyTime("20:00");
      }
    } else {
      setName("");
      setIsRepetitive(false);
      setReminderEnabled(false);
      setReminderType("timer");
      setTimerHours(0);
      setTimerMinutes(30);
      setScheduledLocalDateTime(toLocalDateTimeInputValue(null));
      setDailyTime("20:00");
    }
  }, [open, editingTask]);

  // If user disables Repeat Daily while reminderType is 'daily', switch cleanly to 'timer'
  useEffect(() => {
    if (!isRepetitive && reminderType === "daily") {
      setReminderType("timer");
    }
  }, [isRepetitive, reminderType]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter a task name.");
      return;
    }
    if (trimmed.length > 100) {
      setError("Task name must be 100 characters or fewer.");
      return;
    }

    if (reminderEnabled) {
      if (reminderType === "timer" && timerHours * 60 + timerMinutes < 1) {
        setError("Timer duration must be at least 1 minute.");
        return;
      }
      if (reminderType === "datetime") {
        if (!scheduledLocalDateTime) {
          setError("Please select a date and time.");
          return;
        }
        const chosen = new Date(scheduledLocalDateTime);
        if (Number.isNaN(chosen.getTime()) || chosen.getTime() <= Date.now()) {
          setError("Reminder date and time must be in the future.");
          return;
        }
      }
      if (reminderType === "daily" && !dailyTime) {
        setError("Please select a daily reminder time.");
        return;
      }
    }

    const err = await onSave({
      id: editingTask?.id,
      name: trimmed,
      isRepetitive,
      reminderEnabled,
      reminderType: reminderEnabled ? reminderType : null,
      timerHours,
      timerMinutes,
      scheduledLocalDateTime:
        reminderEnabled && reminderType === "datetime" ? scheduledLocalDateTime : null,
      dailyTime: reminderEnabled && reminderType === "daily" ? dailyTime : null,
    });

    if (err) {
      setError(err);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} titleId="task-modal-title" variant="sheet">
      <form onSubmit={handleSubmit} className="p-5 sm:p-6">
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
        />

        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 id="task-modal-title" className="text-lg font-semibold text-fg">
            {editingTask ? "Edit Task" : "Add Task"}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-card hover:text-fg"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-2.5 text-sm text-danger"
            >
              {error}
            </div>
          )}

          {/* Task Name */}
          <div className="space-y-1.5">
            <label htmlFor="task-name-input" className="block text-sm font-medium text-fg">
              Task name
            </label>
            <input
              id="task-name-input"
              type="text"
              required
              maxLength={100}
              autoFocus
              placeholder="e.g., Study for one hour"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              disabled={isSaving}
              className="h-11 w-full rounded-2xl border border-border bg-bg px-4 text-sm text-fg placeholder:text-muted/70 focus:border-accent"
            />
            <p className="text-right text-xs text-muted">{name.length}/100</p>
          </div>

          {/* Repeat Daily Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/70 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-streak-soft text-streak">
                <Repeat className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <label
                  htmlFor="repeat-daily-toggle"
                  className="block cursor-pointer text-sm font-medium text-fg"
                >
                  Repeat Daily
                </label>
                <p className="text-xs text-muted">
                  Tracks your daily streak and resets at midnight.
                </p>
              </div>
            </div>
            <button
              id="repeat-daily-toggle"
              type="button"
              role="switch"
              aria-checked={isRepetitive}
              disabled={isSaving}
              onClick={() => setIsRepetitive((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                isRepetitive ? "bg-streak" : "bg-muted/30"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  isRepetitive ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Set Reminder Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/70 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <label
                  htmlFor="set-reminder-toggle"
                  className="block cursor-pointer text-sm font-medium text-fg"
                >
                  Set Reminder
                </label>
                <p className="text-xs text-muted">
                  Get a notification when it is time.
                </p>
              </div>
            </div>
            <button
              id="set-reminder-toggle"
              type="button"
              role="switch"
              aria-checked={reminderEnabled}
              disabled={isSaving}
              onClick={() => setReminderEnabled((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                reminderEnabled ? "bg-accent" : "bg-muted/30"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  reminderEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Reminder configuration — shown ONLY when reminderEnabled is true */}
          <AnimatePresence initial={false}>
            {reminderEnabled && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="overflow-hidden"
              >
                <div className="space-y-4 rounded-2xl border border-border bg-bg p-4">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-muted">
                      Reminder type
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Reminder type"
                      className={`grid gap-2 ${
                        isRepetitive ? "grid-cols-3" : "grid-cols-2"
                      }`}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={reminderType === "timer"}
                        onClick={() => setReminderType("timer")}
                        className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors ${
                          reminderType === "timer"
                            ? "border-accent bg-accent text-accent-fg"
                            : "border-border bg-surface text-fg hover:bg-card"
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Timer
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={reminderType === "datetime"}
                        onClick={() => setReminderType("datetime")}
                        className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors ${
                          reminderType === "datetime"
                            ? "border-accent bg-accent text-accent-fg"
                            : "border-border bg-surface text-fg hover:bg-card"
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Date & Time
                      </button>
                      {isRepetitive && (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={reminderType === "daily"}
                          onClick={() => setReminderType("daily")}
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full border text-xs font-medium transition-colors ${
                            reminderType === "daily"
                              ? "border-streak bg-streak text-white"
                              : "border-border bg-surface text-fg hover:bg-card"
                          }`}
                        >
                          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                          Daily
                        </button>
                      )}
                    </div>
                  </div>

                  {reminderType === "timer" && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="timer-hours"
                            className="block text-xs font-medium text-muted"
                          >
                            Hours
                          </label>
                          <input
                            id="timer-hours"
                            type="number"
                            min={0}
                            max={168}
                            value={timerHours}
                            onChange={(e) =>
                              setTimerHours(Math.max(0, Math.min(168, Number(e.target.value) || 0)))
                            }
                            className="h-11 w-full rounded-2xl border border-border bg-surface px-3 text-sm tabular-nums text-fg focus:border-accent"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="timer-minutes"
                            className="block text-xs font-medium text-muted"
                          >
                            Minutes
                          </label>
                          <input
                            id="timer-minutes"
                            type="number"
                            min={0}
                            max={59}
                            value={timerMinutes}
                            onChange={(e) =>
                              setTimerMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))
                            }
                            className="h-11 w-full rounded-2xl border border-border bg-surface px-3 text-sm tabular-nums text-fg focus:border-accent"
                          />
                        </div>
                      </div>
                      {isRepetitive && (
                        <p className="text-xs text-muted">
                          Timer reminders fire once. Choose Daily to repeat every day.
                        </p>
                      )}
                    </div>
                  )}

                  {reminderType === "datetime" && (
                    <div className="space-y-1">
                      <label
                        htmlFor="reminder-datetime"
                        className="block text-xs font-medium text-muted"
                      >
                        Date and time
                      </label>
                      <input
                        id="reminder-datetime"
                        type="datetime-local"
                        value={scheduledLocalDateTime}
                        onChange={(e) => setScheduledLocalDateTime(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-border bg-surface px-3 text-sm text-fg focus:border-accent"
                      />
                    </div>
                  )}

                  {reminderType === "daily" && (
                    <div className="space-y-1">
                      <label
                        htmlFor="reminder-daily-time"
                        className="block text-xs font-medium text-muted"
                      >
                        Daily notification time
                      </label>
                      <input
                        id="reminder-daily-time"
                        type="time"
                        value={dailyTime}
                        onChange={(e) => setDailyTime(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-border bg-surface px-3 text-sm text-fg focus:border-accent"
                      />
                      <p className="text-xs text-muted">
                        Skipped automatically if the task is already completed that day.
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface px-5 text-sm font-medium text-fg transition-colors hover:bg-card"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Save Task
          </button>
        </div>
      </form>
    </Dialog>
  );
}
