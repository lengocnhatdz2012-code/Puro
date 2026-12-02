export const GROQ_ERROR_CODES = [
  "noApiKey",
  "invalidKey",
  "rateLimit",
  "modelUnavailable",
  "requestTooLarge",
  "network",
  "aborted",
  "malformed",
  "empty",
  "badRequest",
  "forbidden",
  "server",
  "unknown",
] as const;
export type GroqErrorCode = (typeof GROQ_ERROR_CODES)[number];

export class GroqError extends Error {
  readonly code: GroqErrorCode;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  /** Provider message, with anything that looks like a key removed. */
  readonly detail?: string;
  readonly model?: string;

  constructor(
    code: GroqErrorCode,
    options: { status?: number; retryAfterSeconds?: number; detail?: string; model?: string } = {},
  ) {
    super(options.detail ?? code);
    this.name = "GroqError";
    this.code = code;
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.detail = options.detail ? redactSecrets(options.detail) : undefined;
    this.model = options.model;
  }
}

export function redactSecrets(text: string): string {
  return text.replace(/gsk_[A-Za-z0-9_-]+/g, "gsk_…");
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof GroqError && error.code === "aborted")
  );
}

export function toGroqError(error: unknown): GroqError {
  if (error instanceof GroqError) return error;
  if (isAbortError(error)) return new GroqError("aborted");
  if (error instanceof TypeError) return new GroqError("network", { detail: error.message });
  return new GroqError("unknown", { detail: error instanceof Error ? error.message : undefined });
}

interface ErrorBody {
  error?: { message?: string; code?: string; type?: string };
}

const MODEL_ERROR_CODES = new Set([
  "model_not_found",
  "model_decommissioned",
  "model_not_active",
  "model_terms_required",
  "model_permission_blocked_project",
  "model_permission_blocked_org",
]);

function parseRetryAfter(headers: Headers, message: string | undefined): number | undefined {
  const header = Number(headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return Math.ceil(header);
  const match = message?.match(/try again in ([\d.]+)\s*(ms|s|m)/i);
  if (!match) return undefined;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const seconds = unit === "ms" ? value / 1000 : unit === "m" ? value * 60 : value;
  return Math.max(1, Math.ceil(seconds));
}

/** Map an HTTP error response from Groq to a typed GroqError. */
export function errorFromResponse(response: Response, body: unknown, model?: string): GroqError {
  const info = (body as ErrorBody | null)?.error;
  const message = info?.message;
  const providerCode = info?.code;
  const base = { status: response.status, detail: message, model };

  if (providerCode && MODEL_ERROR_CODES.has(providerCode)) return new GroqError("modelUnavailable", base);

  switch (response.status) {
    case 401:
      return new GroqError("invalidKey", base);
    case 403:
      return /model/i.test(message ?? "")
        ? new GroqError("modelUnavailable", base)
        : new GroqError("forbidden", base);
    case 404:
      return new GroqError("modelUnavailable", base);
    case 413:
      return new GroqError("requestTooLarge", base);
    case 429:
      return new GroqError("rateLimit", {
        ...base,
        retryAfterSeconds: parseRetryAfter(response.headers, message),
      });
    case 400:
      if (/model/i.test(message ?? "") && /(not exist|not found|decommission|not supported)/i.test(message ?? "")) {
        return new GroqError("modelUnavailable", base);
      }
      if (/(too large|reduce the length|context length|maximum context)/i.test(message ?? "")) {
        return new GroqError("requestTooLarge", base);
      }
      return new GroqError("badRequest", base);
    default:
      return response.status >= 500 ? new GroqError("server", base) : new GroqError("unknown", base);
  }
}
