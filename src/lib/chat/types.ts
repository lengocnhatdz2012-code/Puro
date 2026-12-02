import type { AssistantId } from "@/config/assistants";
import type { FileFormat } from "@/lib/files/registry";
import type { ExtractedContent } from "@/lib/files/types";
import type { GroqErrorCode } from "@/lib/groq/errors";

export interface Conversation {
  id: string;
  title: string;
  /** The assistant that will answer the next message. Past messages keep their own. */
  assistantId: AssistantId;
  createdAt: number;
  updatedAt: number;
}

export type MessageStatus = "streaming" | "done" | "stopped" | "error";

export interface MessageError {
  code: GroqErrorCode;
  detail?: string;
  model?: string;
  retryAfterSeconds?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  /** User messages: attachments sent with this message. */
  attachmentIds: string[];
  /** Assistant messages: who wrote the reply, and with which model. */
  assistantId?: AssistantId;
  modelId?: string;
  status: MessageStatus;
  error?: MessageError;
  finishReason?: string | null;
}

export interface StoredAttachment {
  id: string;
  conversationId: string;
  name: string;
  size: number;
  mimeType: string;
  format: FileFormat;
  createdAt: number;
  /** The original file, kept so images and documents can be previewed later. */
  blob: Blob;
  content: ExtractedContent;
}
