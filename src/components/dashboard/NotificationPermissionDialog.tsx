"use client";

import React from "react";
import { Bell, Smartphone } from "lucide-react";
import { Dialog } from "@/components/Dialog";

interface NotificationPermissionDialogProps {
  open: boolean;
  isIosNeedsHomeScreen: boolean;
  onEnable: () => void;
  onSkip: () => void;
}

export function NotificationPermissionDialog({
  open,
  isIosNeedsHomeScreen,
  onEnable,
  onSkip,
}: NotificationPermissionDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onSkip}
      titleId="notif-permission-title"
      variant="modal"
    >
      <div className="p-6">
        <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
          {isIosNeedsHomeScreen ? (
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Bell className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        <h1 id="notif-permission-title" className="text-lg font-semibold text-fg">
          {isIosNeedsHomeScreen
            ? "Add StreakFlow to your Home Screen"
            : "Enable task notifications"}
        </h1>

        {isIosNeedsHomeScreen ? (
          <div className="mt-2 space-y-2.5 text-sm text-muted leading-relaxed">
            <p>
              On iPhone and iPad (iOS 16.4 or later), web notifications only work after
              adding StreakFlow to your Home Screen:
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-fg">
              <li>Tap the <strong>Share</strong> button in Safari.</li>
              <li>Select <strong>Add to Home Screen</strong>.</li>
              <li>Open StreakFlow from your Home Screen and allow notifications.</li>
            </ol>
          </div>
        ) : (
          <div className="mt-2 space-y-3 text-sm text-muted leading-relaxed">
            <p>
              Your reminder is saved! Allow browser notifications so StreakFlow can
              notify you when a task is due.
            </p>
            <ul className="space-y-1.5 rounded-2xl border border-border bg-card/70 p-3.5 text-xs text-fg">
              <li>• <strong>Tab open:</strong> Notification plus a soft chime (if audio is allowed).</li>
              <li>• <strong>Tab closed, browser running:</strong> Push notification with system sound.</li>
              <li>• <strong>Browser fully closed / device off:</strong> Delivery may be delayed or skipped.</li>
              <li>• <strong>Silent or focus mode:</strong> No sound will play.</li>
            </ul>
            <p className="text-xs text-muted">
              These are best-effort browser notifications, not guaranteed alarms.
            </p>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface px-5 text-sm font-medium text-fg transition-colors hover:bg-card"
          >
            {isIosNeedsHomeScreen ? "Got it" : "Not now"}
          </button>
          {!isIosNeedsHomeScreen && (
            <button
              type="button"
              autoFocus
              onClick={onEnable}
              className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90"
            >
              Allow Notifications
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
