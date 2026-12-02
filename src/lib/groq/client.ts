import { GROQ_API_BASE_URL } from "@/config/groq";
import { errorFromResponse, GroqError, isAbortError, toGroqError } from "./errors";
import { stripThinkBlocks, ThinkTagFilter } from "./think-filter";

/**
 * The single place that talks to Groq. Every feature (chat, vision/OCR,
 * model availability checks) goes through these functions.
 */

export type GroqContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface GroqMessage {
  role: "system" | "user" | "assistant";
  content: string | GroqContentPart[];
}

export interface ChatRequest {
  apiKey: string;
  model: string;
  messages: GroqMessage[];
  temperature?: number;
  maxCompletionTokens?: number;
  /** Extra provider parameters, e.g. reasoning settings. */
  params?: Record<string, unknown>;
  signal?: AbortSignal;
  /** Overridable for tests; defaults to the official Groq endpoint. */
  baseUrl?: string;
}

export interface StreamResult {
  finishReason: string | null;
}

const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_RETRY_WAIT_SECONDS = 30;

function requireKey(apiKey: string): string {
  const key = apiKey.trim();
  if (!key) throw new GroqError("noApiKey");
  return key;
}

async function postChat(request: ChatRequest, stream: boolean): Promise<Response> {
  const apiKey = requireKey(request.apiKey);
  const body = {
    model: request.model,
    messages: request.messages,
    stream,
    ...(request.temperature !== undefined && { temperature: request.temperature }),
    ...(request.maxCompletionTokens !== undefined && { max_completion_tokens: request.maxCompletionTokens }),
    ...request.params,
  };

  let response: Response;
  try {
    response = await fetch(`${request.baseUrl ?? GROQ_API_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: request.signal,
    });
  } catch (error) {
    throw isAbortError(error) ? new GroqError("aborted") : new GroqError("network");
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw errorFromResponse(response, errorBody, request.model);
  }
  return response;
}

function sleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new GroqError("aborted"));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GroqError("aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

interface StreamChunk {
  error?: { message?: string; code?: string };
  choices?: { delta?: { content?: unknown }; finish_reason?: string | null }[];
}

/** Stream a chat completion. `onToken` receives visible text only. */
export async function streamChat(request: ChatRequest, onToken: (text: string) => void): Promise<StreamResult> {
  const response = await postChat(request, true);
  const reader = response.body?.getReader();
  if (!reader) throw new GroqError("malformed");

  const decoder = new TextDecoder();
  const filter = new ThinkTagFilter();
  let buffer = "";
  let finishReason: string | null = null;
  let producedText = false;

  const emit = (text: string) => {
    if (!text) return;
    producedText = true;
    onToken(text);
  };

  const handleLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) return; // comments / keep-alives
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;

    let chunk: StreamChunk;
    try {
      chunk = JSON.parse(payload) as StreamChunk;
    } catch {
      throw new GroqError("malformed");
    }
    if (chunk.error) {
      throw new GroqError("server", { detail: chunk.error.message, model: request.model });
    }
    const choice = chunk.choices?.[0];
    if (!choice) return;
    if (typeof choice.delta?.content === "string") emit(filter.push(choice.delta.content));
    if (choice.finish_reason) finishReason = choice.finish_reason;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        handleLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    handleLine(buffer);
  } catch (error) {
    reader.cancel().catch(() => undefined);
    throw error instanceof GroqError || isAbortError(error) ? toGroqError(error) : new GroqError("network");
  }

  emit(filter.flush());
  if (!producedText) throw new GroqError("empty", { model: request.model });
  return { finishReason };
}

interface CompletionBody {
  choices?: { message?: { content?: unknown } }[];
}

/** Non-streaming completion with polite retries on rate limits. */
export async function completeChat(request: ChatRequest): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await postChat(request, false);
      const body = (await response.json().catch(() => null)) as CompletionBody | null;
      const content = body?.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new GroqError("malformed", { model: request.model });
      const text = stripThinkBlocks(content);
      if (!text) throw new GroqError("empty", { model: request.model });
      return text;
    } catch (error) {
      const groqError = toGroqError(error);
      if (groqError.code !== "rateLimit" || attempt >= MAX_RATE_LIMIT_RETRIES) throw groqError;
      const wait = Math.min(groqError.retryAfterSeconds ?? 2 ** (attempt + 1), MAX_RETRY_WAIT_SECONDS);
      await sleep(wait * 1000, request.signal);
    }
  }
}

/** List the model IDs this API key can currently use. */
export async function listModels(apiKey: string, signal?: AbortSignal, baseUrl?: string): Promise<string[]> {
  const key = requireKey(apiKey);
  let response: Response;
  try {
    response = await fetch(`${baseUrl ?? GROQ_API_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal,
    });
  } catch (error) {
    throw isAbortError(error) ? new GroqError("aborted") : new GroqError("network");
  }
  if (!response.ok) throw errorFromResponse(response, await response.json().catch(() => null));
  const body = (await response.json().catch(() => null)) as { data?: { id?: unknown }[] } | null;
  if (!body || !Array.isArray(body.data)) throw new GroqError("malformed");
  return body.data.map((entry) => entry.id).filter((id): id is string => typeof id === "string");
}
