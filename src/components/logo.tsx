/** Puro's mark: a smooth pebble with a quiet ":3" face. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M20 3.5c8.6 0 16.5 5.6 16.5 15.6 0 10.6-7.4 17.4-16.9 17.4C10.8 36.5 3.5 30 3.5 20.6 3.5 10.4 11.3 3.5 20 3.5z"
        fill="var(--accent)"
      />
      <circle cx="14.5" cy="17" r="1.7" fill="var(--accent-fg)" />
      <circle cx="25.5" cy="17" r="1.7" fill="var(--accent-fg)" />
      <path
        d="M14.5 23c1.6 2.4 4 3 5.5 1.6 1.5 1.4 3.9.8 5.5-1.6"
        fill="none"
        stroke="var(--accent-fg)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className="size-7" />
      <span className="font-serif text-[1.35rem] font-semibold tracking-tight">Puro</span>
    </span>
  );
}
