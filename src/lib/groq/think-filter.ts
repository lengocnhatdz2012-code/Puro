const OPEN_TAG = "<think>";
const CLOSE_TAG = "</think>";

/** Length of the longest suffix of `text` that is a proper prefix of `tag`. */
function partialTagSuffix(text: string, tag: string): number {
  const max = Math.min(text.length, tag.length - 1);
  for (let length = max; length > 0; length--) {
    if (tag.startsWith(text.slice(text.length - length))) return length;
  }
  return 0;
}

/**
 * Removes `<think>…</think>` blocks from streamed text, even when a tag is
 * split across chunks. Some reasoning models inline their thoughts this way;
 * Puro shows only the final answer.
 */
export class ThinkTagFilter {
  private buffer = "";
  private insideThought = false;

  push(chunk: string): string {
    this.buffer += chunk;
    let output = "";

    for (;;) {
      if (this.insideThought) {
        const end = this.buffer.indexOf(CLOSE_TAG);
        if (end === -1) {
          this.buffer = this.buffer.slice(this.buffer.length - partialTagSuffix(this.buffer, CLOSE_TAG));
          return output;
        }
        this.buffer = this.buffer.slice(end + CLOSE_TAG.length).replace(/^\s+/, "");
        this.insideThought = false;
        continue;
      }

      const start = this.buffer.indexOf(OPEN_TAG);
      if (start === -1) {
        const hold = partialTagSuffix(this.buffer, OPEN_TAG);
        output += this.buffer.slice(0, this.buffer.length - hold);
        this.buffer = this.buffer.slice(this.buffer.length - hold);
        return output;
      }
      output += this.buffer.slice(0, start);
      this.buffer = this.buffer.slice(start + OPEN_TAG.length);
      this.insideThought = true;
    }
  }

  /** Emit anything still held back once the stream has ended. */
  flush(): string {
    const rest = this.insideThought ? "" : this.buffer;
    this.buffer = "";
    this.insideThought = false;
    return rest;
  }
}

/** Non-streaming variant for complete responses. */
export function stripThinkBlocks(text: string): string {
  const filter = new ThinkTagFilter();
  return (filter.push(text) + filter.flush()).trim();
}
