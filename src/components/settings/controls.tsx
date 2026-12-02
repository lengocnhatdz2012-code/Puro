"use client";

import type { ReactNode } from "react";

export function SettingBlock({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-bold">{title}</h3>
        {help && <p className="mt-1 text-[13px] text-fg-muted">{help}</p>}
      </div>
      {children}
    </section>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Radio-style segmented control with keyboard support from native buttons. */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-control bg-surface-2 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
            option.value === value ? "bg-surface text-fg shadow-soft" : "text-fg-muted hover:text-fg"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const FIELD_CLASS =
  "h-10 w-full rounded-control border border-line bg-surface px-3 text-sm outline-none transition-colors placeholder:text-fg-subtle focus:border-accent";
