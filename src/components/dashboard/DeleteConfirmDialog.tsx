"use client";

import React from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog } from "@/components/Dialog";

interface DeleteConfirmDialogProps {
  open: boolean;
  taskName: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmDialog({
  open,
  taskName,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} titleId="delete-task-title" variant="modal">
      <div className="p-6">
        <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 id="delete-task-title" className="text-lg font-semibold text-fg">
          Delete this task?
        </h1>
        <p className="mt-2 text-sm text-muted leading-relaxed">
          <strong className="text-fg">&ldquo;{taskName}&rdquo;</strong> and any
          scheduled reminder or streak history for it will be permanently removed.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          {/* Per Modern Web Guidance: autofocus safe Cancel action in destructive confirmations */}
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            disabled={isDeleting}
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface px-5 text-sm font-medium text-fg transition-colors hover:bg-card"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-danger px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isDeleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Delete
          </button>
        </div>
      </div>
    </Dialog>
  );
}
