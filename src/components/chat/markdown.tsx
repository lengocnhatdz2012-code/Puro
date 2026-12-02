"use client";

import { isValidElement, memo, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { useCopy } from "@/hooks/use-copy";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/icons";

/** Plain text of a React subtree (used to copy highlighted code exactly as written). */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function CodeBlock({ children }: ComponentProps<"pre">) {
  const t = useT();
  const { copied, copy } = useCopy();
  const language = isValidElement<{ className?: string }>(children)
    ? children.props.className?.match(/language-([\w+#-]+)/)?.[1]
    : undefined;

  return (
    <div className="code-block my-4 overflow-hidden rounded-card border border-line bg-surface-2">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-3 px-3.5 py-1.5">
        <span className="font-mono text-xs text-fg-muted">{language ?? "text"}</span>
        <button
          type="button"
          onClick={() => copy(textOf(children).replace(/\n$/, ""))}
          className="flex items-center gap-1.5 rounded-md px-1.5 py-1 font-sans text-xs font-semibold text-fg-muted transition-colors hover:text-fg"
        >
          <Icon name={copied ? "check" : "copy"} className="size-3.5" />
          {copied ? t("code.copied") : t("code.copy")}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

function ExternalLink({ href, children }: ComponentProps<"a">) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const COMPONENTS: Components = { pre: CodeBlock, a: ExternalLink };
const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [
  rehypeKatex,
  [rehypeHighlight, { ignoreMissing: true }],
];

export const Markdown = memo(function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-puro">
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
});
