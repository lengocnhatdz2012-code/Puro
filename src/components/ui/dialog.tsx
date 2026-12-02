"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "@/i18n/provider";
import { IconButton } from "./button";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Tailwind max-width class for the panel. */
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

const WIDTHS = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl" } as const;

/** Modal built on the native <dialog>: focus trap, Escape and inert background come for free. */
export function Dialog({ open, onClose, title, size = "md", children }: DialogProps) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className={`m-auto max-h-[88dvh] w-[calc(100vw-1.5rem)] ${WIDTHS[size]} overflow-hidden rounded-2xl border border-line bg-surface p-0 shadow-soft`}
    >
      {open && (
        <div className="flex max-h-[88dvh] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <h2 id={titleId} className="font-serif text-lg font-semibold">
              {title}
            </h2>
            <IconButton icon="x" label={t("common.close")} onClick={onClose} />
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}
