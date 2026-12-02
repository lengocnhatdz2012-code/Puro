/**
 * Converts the simple HTML produced by Mammoth (DOCX) into Markdown so that
 * headings, lists and tables survive extraction.
 */

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\s+/g, " ");
  if (!(node instanceof Element)) return "";

  const inner = Array.from(node.childNodes).map(inline).join("");
  const trimmed = inner.trim();
  switch (node.tagName.toLowerCase()) {
    case "strong":
    case "b":
      return trimmed ? `**${trimmed}**` : inner;
    case "em":
    case "i":
      return trimmed ? `*${trimmed}*` : inner;
    case "a": {
      const href = node.getAttribute("href");
      return href && trimmed ? `[${trimmed}](${href})` : inner;
    }
    case "br":
      return "\n";
    default:
      return inner;
  }
}

function listToMarkdown(list: Element, depth: number): string {
  const ordered = list.tagName.toLowerCase() === "ol";
  const isList = (element: Element) => ["ul", "ol"].includes(element.tagName.toLowerCase());

  return Array.from(list.children)
    .filter((child) => child.tagName.toLowerCase() === "li")
    .map((item, index) => {
      const nested = Array.from(item.children).filter(isList);
      const text = Array.from(item.childNodes)
        .filter((child) => !(child instanceof Element && nested.includes(child)))
        .map(inline)
        .join("")
        .trim();
      const marker = ordered ? `${index + 1}.` : "-";
      const lines = [`${"  ".repeat(depth)}${marker} ${text}`];
      nested.forEach((child) => lines.push(listToMarkdown(child, depth + 1)));
      return lines.join("\n");
    })
    .join("\n");
}

function tableToMarkdown(table: Element): string {
  const rows = Array.from(table.querySelectorAll("tr")).map((row) =>
    Array.from(row.children)
      .filter((cell) => ["td", "th"].includes(cell.tagName.toLowerCase()))
      .map((cell) => inline(cell).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|").trim()),
  );
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0) return "";

  const pad = (row: string[]) => `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
  const [header, ...body] = rows;
  return [pad(header), `| ${Array(width).fill("---").join(" | ")} |`, ...body.map(pad)].join("\n");
}

function blocks(parent: Element): string {
  const parts: string[] = [];
  for (const child of Array.from(parent.children)) {
    const tag = child.tagName.toLowerCase();
    const heading = tag.match(/^h([1-6])$/);
    if (heading) {
      const text = inline(child).trim();
      if (text) parts.push(`${"#".repeat(Number(heading[1]))} ${text}`);
    } else if (tag === "p") {
      const text = inline(child).trim();
      if (text) parts.push(text);
    } else if (tag === "ul" || tag === "ol") {
      parts.push(listToMarkdown(child, 0));
    } else if (tag === "table") {
      parts.push(tableToMarkdown(child));
    } else {
      parts.push(blocks(child));
    }
  }
  return parts.filter(Boolean).join("\n\n");
}

export function htmlToMarkdown(html: string): { markdown: string; imageCount: number } {
  const document = new DOMParser().parseFromString(html, "text/html");
  const images = document.querySelectorAll("img");
  const imageCount = images.length;
  images.forEach((image) => image.remove());
  return { markdown: blocks(document.body).replace(/\n{3,}/g, "\n\n").trim(), imageCount };
}
