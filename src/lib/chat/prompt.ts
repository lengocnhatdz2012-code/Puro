import { HISTORY_BUDGET_CHARS } from "@/config/processing";
import { buildStylePrompt } from "@/config/persona";
import { buildAttachmentContext } from "@/lib/files/context";
import type { GroqMessage } from "@/lib/groq/client";
import type { ChatMessage, StoredAttachment } from "./types";

const ATTACHMENTS_WITHOUT_TEXT = "[The user sent attachments without any text.]";

interface BuildInput {
  /** The assistant's (possibly user-edited) system prompt. */
  systemPrompt: string;
  emoticon: string;
  /** Conversation messages in order, ending with the user message to answer. */
  messages: ChatMessage[];
  /** Every attachment in the conversation. */
  attachments: StoredAttachment[];
}

function userContent(message: ChatMessage, attachments: StoredAttachment[]): string {
  const names = message.attachmentIds
    .map((id) => attachments.find((attachment) => attachment.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const text = message.content.trim();
  if (names.length === 0) return text;
  return `${text || ATTACHMENTS_WITHOUT_TEXT}\n\n[Attached files: ${names.join(", ")}]`;
}

/** Keep the newest messages that fit in the history budget (the last message is always kept). */
function fitHistory(messages: GroqMessage[]): GroqMessage[] {
  const kept: GroqMessage[] = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const length = String(messages[i].content).length;
    if (kept.length > 0 && used + length > HISTORY_BUDGET_CHARS) break;
    kept.unshift(messages[i]);
    used += length;
  }
  while (kept.length > 1 && kept[0].role === "assistant") kept.shift();
  return kept;
}

/**
 * Builds the request for the selected assistant. Attachment context is placed
 * in the system message, so it is available on every turn regardless of which
 * assistant answers, and the visible chat history stays clean.
 */
export function buildRequestMessages({ systemPrompt, emoticon, messages, attachments }: BuildInput): GroqMessage[] {
  const history: GroqMessage[] = messages
    .filter((message) => message.status !== "error" && (message.content.trim() || message.attachmentIds.length))
    .map((message) => ({
      role: message.role,
      content: message.role === "user" ? userContent(message, attachments) : message.content,
    }));

  const userMessages = messages.filter((message) => message.role === "user");
  const latest = userMessages[userMessages.length - 1]?.content ?? "";
  const previous = userMessages[userMessages.length - 2]?.content ?? "";
  // Short follow-ups ("and page 3?") borrow the previous question for retrieval.
  const query = latest.trim().length < 40 ? `${previous}\n${latest}` : latest;

  const attachmentContext = buildAttachmentContext(
    attachments.map(({ name, content }) => ({ name, content })),
    query,
  );

  const system = [systemPrompt.trim(), buildStylePrompt(emoticon), attachmentContext]
    .filter((part): part is string => Boolean(part))
    .join("\n\n");

  return [{ role: "system", content: system }, ...fitHistory(history)];
}
