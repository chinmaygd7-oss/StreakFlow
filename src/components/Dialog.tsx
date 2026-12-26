"use client";

import React, { useEffect, useRef } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  variant?: "modal" | "sheet";
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible native <dialog> wrapper following Modern Web Guidance:
 * - Uses showModal() for native top layer, inert background, ESC & focus return
 * - No redundant role="dialog" or aria-modal
 * - Uses closedby="any" with a pointer fallback for Safari light-dismiss
 */
export function Dialog({
  open,
  onClose,
  titleId,
  variant = "modal",
  className = "",
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        onClose();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);

    // Fallback light dismiss where closedby is not supported
    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    if (!supportsClosedBy) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
      }
    };
  }, [onClose]);

  const positionClasses =
    variant === "sheet"
      ? "m-0 mt-auto w-full max-w-full rounded-t-3xl sm:m-auto sm:max-w-md sm:rounded-2xl"
      : "m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl";

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      className={`${positionClasses} border border-border bg-surface p-0 text-fg shadow-[var(--sf-shadow)] ${className}`}
    >
      {children}
    </dialog>
  );
}
