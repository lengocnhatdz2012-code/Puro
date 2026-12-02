/**
 * Run with: npx tsx --test tests/core.test.ts
 * Covers the pure logic: Groq client (against a local mock server), file
 * chunking/retrieval, prompt assembly and locale completeness.
 */
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { ASSISTANTS } from "../src/config/assistants";
import { pickEmoticon, EMOTICONS } from "../src/config/persona";
import { en } from "../src/i18n/locales/en";
import { de } from "../src/i18n/locales/de";
import { es } from "../src/i18n/locales/es";
import { fr } from "../src/i18n/locales/fr";
import { ja } from "../src/i18n/locales/ja";
import { ko } from "../src/i18n/locales/ko";
import { ru } from "../src/i18n/locales/ru";
import { th } from "../src/i18n/locales/th";
import { vi } from "../src/i18n/locales/vi";
import { zhCN } from "../src/i18n/locales/zh-CN";
import { detectBrowserLocale } from "../src/i18n/languages";
import { translate } from "../src/i18n/translate";
import { buildRequestMessages } from "../src/lib/chat/prompt";
import type { ChatMessage, StoredAttachment } from "../src/lib/chat/types";
import { chunkLines, chunkMarkdown, splitText } from "../src/lib/files/chunking";
import { buildAttachmentContext } from "../src/lib/files/context";
import { parseCsv, sheetToChunks } from "../src/lib/files/processors/spreadsheet";
import { formatPageList } from "../src/lib/files/processors/pdf";
import { mentionedPages, tokenize } from "../src/lib/files/retrieval";
import type { ExtractedContent } from "../src/lib/files/types";
import { completeChat, listModels, streamChat } from "../src/lib/groq/client";
import { GroqError } from "../src/lib/groq/errors";
import { ThinkTagFilter } from "../src/lib/groq/think-filter";

/* ---------------- Groq client against a mock server ---------------- */

let server: Server;
let baseUrl = "";
let nextResponse: (res: import("node:http").ServerResponse) => void = () => undefined;
let lastBody: Record<string, unknown> = {};

before(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      lastBody = raw ? JSON.parse(raw) : {};
      nextResponse(res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const sse = (...payloads: (object | string)[]) =>
  payloads.map((p) => `data: ${typeof p === "string" ? p : JSON.stringify(p)}\n\n`).join("");
const delta = (content: string, finish: string | null = null) => ({ choices: [{ delta: { content }, finish_reason: finish }] });
const request = { apiKey: "gsk_test", model: "m", messages: [{ role: "user" as const, content: "hi" }] };

describe("Groq client", () => {
  it("streams tokens, hides <think> blocks split across chunks, and reports finish reason", async () => {
    nextResponse = (res) => {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write(sse(delta("<thi"), delta("nk>secret reason"), delta("ing</think>Hel")));
      res.write(sse(delta("lo wor"), delta("ld", "stop"), "[DONE]"));
      res.end();
    };
    const tokens: string[] = [];
    const result = await streamChat({ ...request, baseUrl, params: { reasoning_effort: "low" } }, (t) => tokens.push(t));
    assert.equal(tokens.join(""), "Hello world");
    assert.equal(result.finishReason, "stop");
    assert.equal(lastBody.stream, true);
    assert.equal(lastBody.reasoning_effort, "low");
  });

  it("handles lines split mid-JSON across network chunks", async () => {
    const full = sse(delta("ab"), delta("cd"), "[DONE]");
    nextResponse = async (res) => {
      res.writeHead(200);
      for (let i = 0; i < full.length; i += 7) {
        res.write(full.slice(i, i + 7));
        await new Promise((r) => setTimeout(r, 2));
      }
      res.end();
    };
    let text = "";
    await streamChat({ ...request, baseUrl }, (t) => (text += t));
    assert.equal(text, "abcd");
  });

  const failures: [string, number, object, string][] = [
    ["invalid key", 401, { error: { message: "Invalid API Key", code: "invalid_api_key" } }, "invalidKey"],
    ["unknown model", 404, { error: { message: "The model `x` does not exist", code: "model_not_found" } }, "modelUnavailable"],
    ["blocked model", 403, { error: { message: "model_permission_blocked_org", code: "model_permission_blocked_org" } }, "modelUnavailable"],
    ["too large", 413, { error: { message: "Request too large" } }, "requestTooLarge"],
    ["server", 503, { error: { message: "down" } }, "server"],
  ];
  for (const [name, status, body, code] of failures) {
    it(`maps ${name} (${status}) to ${code}`, async () => {
      nextResponse = (res) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      await assert.rejects(streamChat({ ...request, baseUrl }, () => undefined), (e: GroqError) => e.code === code && e.status === status);
    });
  }

  it("reads Retry-After on rate limits", async () => {
    nextResponse = (res) => {
      res.writeHead(429, { "retry-after": "7", "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Rate limit reached" } }));
    };
    await assert.rejects(streamChat({ ...request, baseUrl }, () => undefined), (e: GroqError) => e.code === "rateLimit" && e.retryAfterSeconds === 7);
  });

  it("rejects malformed stream data and empty replies", async () => {
    nextResponse = (res) => {
      res.writeHead(200);
      res.end("data: {not json}\n\n");
    };
    await assert.rejects(streamChat({ ...request, baseUrl }, () => undefined), (e: GroqError) => e.code === "malformed");

    nextResponse = (res) => {
      res.writeHead(200);
      res.end(sse({ choices: [{ delta: {}, finish_reason: "stop" }] }, "[DONE]"));
    };
    await assert.rejects(streamChat({ ...request, baseUrl }, () => undefined), (e: GroqError) => e.code === "empty");
  });

  it("requires an API key and never leaks it in error detail", async () => {
    await assert.rejects(streamChat({ ...request, apiKey: "  ", baseUrl }, () => undefined), (e: GroqError) => e.code === "noApiKey");
    const error = new GroqError("badRequest", { detail: "bad key gsk_ABC123xyz provided" });
    assert.ok(!error.detail?.includes("ABC123"));
  });

  it("reports network failures", async () => {
    await assert.rejects(
      streamChat({ ...request, baseUrl: "http://127.0.0.1:1" }, () => undefined),
      (e: GroqError) => e.code === "network",
    );
  });

  it("supports stopping generation mid-stream", async () => {
    nextResponse = async (res) => {
      res.writeHead(200);
      res.write(sse(delta("one ")));
      await new Promise((r) => setTimeout(r, 300));
      res.write(sse(delta("two"), "[DONE]"));
      res.end();
    };
    const controller = new AbortController();
    let text = "";
    await assert.rejects(
      streamChat({ ...request, baseUrl, signal: controller.signal }, (t) => {
        text += t;
        controller.abort();
      }),
      (e: GroqError) => e.code === "aborted",
    );
    assert.equal(text, "one ");
  });

  it("completes non-streaming requests and retries once after a rate limit", async () => {
    let calls = 0;
    nextResponse = (res) => {
      calls++;
      if (calls === 1) {
        res.writeHead(429, { "retry-after": "1", "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "slow down" } }));
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "<think>x</think>done" } }] }));
    };
    assert.equal(await completeChat({ ...request, baseUrl }), "done");
    assert.equal(calls, 2);
  });

  it("lists models", async () => {
    nextResponse = (res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ data: [{ id: "a/b" }, { id: "c" }] }));
    };
    assert.deepEqual(await listModels("gsk_x", undefined, baseUrl), ["a/b", "c"]);
  });
});

describe("ThinkTagFilter", () => {
  it("passes plain text through and drops unterminated thoughts", () => {
    const filter = new ThinkTagFilter();
    assert.equal(filter.push("a < b and 3 <5") + filter.flush(), "a < b and 3 <5");
    const second = new ThinkTagFilter();
    assert.equal(second.push("ok<think>never closed") + second.flush(), "ok");
  });
});

/* ---------------- File processing ---------------- */

describe("chunking", () => {
  it("keeps source code byte-for-byte across line chunks", () => {
    const source = Array.from({ length: 400 }, (_, i) => `  const value${i} = "${"x".repeat(i % 40)}"; // ${i}`).join("\n");
    const chunks = chunkLines(source);
    assert.ok(chunks.length > 1);
    assert.equal(chunks.map((c) => c.text).join("\n"), source);
    assert.match(chunks[1].ref, /^lines \d+-\d+$/);
  });

  it("splits oversize paragraphs and never produces empty chunks", () => {
    const chunks = splitText("word ".repeat(5000));
    assert.ok(chunks.length > 5);
    assert.ok(chunks.every((chunk) => chunk.length > 0 && chunk.length <= 4500));
  });

  it("chunks Markdown by heading and ignores # inside code fences", () => {
    const chunks = chunkMarkdown("# One\ntext\n\n```py\n# comment\n```\n\n## Two\nmore");
    assert.deepEqual(chunks.map((c) => c.ref), ["One", "Two"]);
  });

  it("parses CSV with quotes, escaped quotes, newlines and alternative delimiters", () => {
    assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\n"multi\nline",3\n'), [
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["multi\nline", "3"],
    ]);
    assert.deepEqual(parseCsv("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  });

  it("repeats the header and keeps row numbers in spreadsheet chunks", () => {
    const rows = [["name", "qty"], ...Array.from({ length: 600 }, (_, i) => [`item ${i}`, String(i)])];
    const chunks = sheetToChunks("Sales", rows, []);
    assert.ok(chunks.length > 1);
    assert.ok(chunks.every((c) => c.text.startsWith("| row | name | qty |")));
    assert.match(chunks[0].ref, /^Sales rows 2-\d+$/);
    assert.match(chunks[chunks.length - 1].ref, /-601$/);
  });

  it("formats page lists and finds page mentions", () => {
    assert.equal(formatPageList([1, 2, 3, 5, 7, 8]), "1-3, 5, 7-8");
    assert.deepEqual(mentionedPages("what is on page 12 and p. 3?"), [12, 3]);
    assert.ok(tokenize("日本語のテキスト").includes("日本"));
  });
});

function makeContent(texts: string[], overrides: Partial<ExtractedContent> = {}): ExtractedContent {
  return {
    format: "pdf",
    pageCount: texts.length,
    warnings: [],
    characters: texts.join("").length,
    chunks: texts.map((text, i) => ({ id: `c${i}`, ref: `page ${i + 1}`, text, page: i + 1 })),
    ...overrides,
  };
}

describe("attachment context", () => {
  it("includes small files in full and labels sources", () => {
    const context = buildAttachmentContext([{ name: "a.pdf", content: makeContent(["alpha", "beta"]) }], "anything");
    assert.ok(context?.includes("[page 1]") && context.includes("alpha") && context.includes("beta"));
    assert.ok(!context?.includes("too large"));
  });

  it("retrieves the relevant sections of large files and says it is partial", () => {
    const filler = (n: number) => `Lorem ipsum filler section ${n}. `.repeat(120);
    const pages = Array.from({ length: 60 }, (_, i) => (i === 41 ? "The zebra migration route crosses the river." : filler(i)));
    const other = makeContent(["short second file about giraffes"], { format: "text" });
    const context = buildAttachmentContext(
      [
        { name: "big.pdf", content: makeContent(pages) },
        { name: "small.txt", content: other },
      ],
      "Where does the zebra migration cross?",
    )!;
    assert.ok(context.includes("zebra migration route"), "relevant page retrieved");
    assert.ok(context.includes("[page 42]"));
    assert.ok(context.includes("giraffes"), "every file stays represented");
    assert.ok(context.includes("too large to include in full"));
    assert.ok(context.length < 60_000);
  });

  it("fences code with the right language", () => {
    const code = makeContent(["const a = `x`;"], { format: "code", language: "javascript" });
    const context = buildAttachmentContext([{ name: "a.js", content: code }], "")!;
    assert.ok(context.includes("```javascript\nconst a = `x`;\n```"));
  });
});

/* ---------------- Prompt assembly ---------------- */

const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: Math.random().toString(),
  conversationId: "c1",
  role: "user",
  content: "",
  createdAt: 0,
  attachmentIds: [],
  status: "done",
  ...over,
});

describe("prompt assembly", () => {
  const attachment: StoredAttachment = {
    id: "f1",
    conversationId: "c1",
    name: "report.pdf",
    size: 10,
    mimeType: "application/pdf",
    format: "pdf",
    createdAt: 0,
    blob: new Blob(["x"]),
    content: makeContent(["Quarterly revenue was 42 million."]),
  };

  it("gives every assistant the same attachment context, shared style and an emoticon", () => {
    const messages = [
      message({ content: "Summarise this", attachmentIds: ["f1"] }),
      message({ role: "assistant", content: "Revenue was 42M ^^", assistantId: "mate" }),
      message({ content: "And compare it with last year?" }),
    ];
    for (const assistant of Object.values(ASSISTANTS)) {
      const result = buildRequestMessages({ systemPrompt: assistant.defaultSystemPrompt, emoticon: ":3", messages, attachments: [attachment] });
      assert.equal(result[0].role, "system");
      const system = String(result[0].content);
      assert.ok(system.startsWith(assistant.defaultSystemPrompt));
      assert.ok(system.includes("Quarterly revenue was 42 million."));
      assert.ok(system.includes("use: :3"));
      assert.ok(system.includes("language of the user's latest message"));
      assert.equal(result.length, 4);
      assert.ok(String(result[1].content).includes("[Attached files: report.pdf]"));
    }
  });

  it("skips failed replies and trims old history but keeps the latest message", () => {
    const long = "x".repeat(30_000);
    const messages = [
      message({ content: long }),
      message({ role: "assistant", content: long }),
      message({ role: "assistant", content: "boom", status: "error" }),
      message({ content: long }),
      message({ content: "latest question" }),
    ];
    const result = buildRequestMessages({ systemPrompt: "p", emoticon: "^^", messages, attachments: [] });
    assert.equal(result[result.length - 1].content, "latest question");
    assert.ok(!result.some((m) => m.content === "boom"));
    assert.ok(result.length < 5);
    assert.equal(result[1].role, "user");
  });

  it("rotates emoticons through the whole list within a conversation", () => {
    const seen = new Set(Array.from({ length: EMOTICONS.length }, (_, i) => pickEmoticon("conv-123", i)));
    assert.equal(seen.size, EMOTICONS.length);
    assert.notEqual(pickEmoticon("conv-123", 0), pickEmoticon("conv-123", 1));
  });
});

/* ---------------- i18n ---------------- */

describe("i18n", () => {
  const catalogs = { vi, th, ru, es, fr, de, ja, ko, "zh-CN": zhCN };
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

  for (const [locale, catalog] of Object.entries(catalogs)) {
    it(`${locale} has every key, no extras, matching placeholders and no leftover English`, () => {
      const keys = Object.keys(en);
      assert.deepEqual(Object.keys(catalog).sort(), [...keys].sort());
      for (const key of keys) {
        const value = (catalog as Record<string, string>)[key];
        assert.ok(value.trim().length > 0, `${locale}:${key} empty`);
        assert.equal(placeholders(value), placeholders((en as Record<string, string>)[key]), `${locale}:${key} placeholders`);
      }
      // Only genuine cognates and proper names may equal the English text.
      const MAY_EQUAL_ENGLISH = /^(theme\.(sakura|mono|mocha|sage)|sidebar\.conversations|header\.assistants|settings\.tab\.(assistants|general)|errors\.detail|settings\.appearance\.system)$/;
      const identical = keys.filter(
        (k) => (catalog as Record<string, string>)[k] === (en as Record<string, string>)[k] && !MAY_EQUAL_ENGLISH.test(k),
      );
      assert.deepEqual(identical, [], `${locale} has untranslated strings`);
    });
  }

  it("falls back to English for missing keys and keeps unknown placeholders", () => {
    assert.equal(translate("en", "common.cancel"), "Cancel");
    assert.equal(translate("ja", "sidebar.madeBy", { name: "NSkyman (Ngoc Nhat)" }), "作成: NSkyman (Ngoc Nhat)");
    assert.equal(translate("en", "composer.removeFile"), "Remove {name}");
  });

  it("detects the browser language and defaults to English", () => {
    assert.equal(detectBrowserLocale(["vi-VN", "en"]), "vi");
    assert.equal(detectBrowserLocale(["zh-Hans-CN"]), "zh-CN");
    assert.equal(detectBrowserLocale(["zh"]), "zh-CN");
    assert.equal(detectBrowserLocale(["pt-BR", "fr-CA"]), "fr");
    assert.equal(detectBrowserLocale(["sw", "ar"]), "en");
  });
});
