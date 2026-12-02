import { ASSISTANTS, type AssistantId } from "@/config/assistants";

const SIZES = { sm: "size-7 text-[13px]", md: "size-9 text-base", lg: "size-14 text-2xl" } as const;

/** A tinted pebble with the assistant's initial. Colour comes from its hue, blended with the theme. */
export function AssistantAvatar({ id, size = "md" }: { id: AssistantId; size?: keyof typeof SIZES }) {
  const { name, hue } = ASSISTANTS[id];
  return (
    <span
      aria-hidden="true"
      className={`pebble grid shrink-0 place-items-center font-serif font-semibold text-fg ${SIZES[size]}`}
      style={{ background: `color-mix(in oklab, oklch(0.72 0.1 ${hue}) 48%, var(--surface))` }}
    >
      {name[0]}
    </span>
  );
}
