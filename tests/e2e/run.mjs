/**
 * Browser end-to-end checks against a running Puro (default http://localhost:3100).
 * Groq is mocked at the network layer, so no API key or credit is needed.
 *
 * Requires: playwright-core with a Chromium build
 *   (npm i playwright-core && npx playwright-core install chromium-headless-shell)
 * Run: PLAYWRIGHT_MODULE=<path to playwright-core> node tests/e2e/run.mjs
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import { makeDocx, makePdf, makePng, makeXlsx } from "./fixtures.mjs";

const require = createRequire(process.env.PLAYWRIGHT_MODULE ?? "/tmp/e2e/package.json");
const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/shots";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log("PASS", name);
  } catch (error) {
    results.push([false, name]);
    console.log("FAIL", name, "\n     ", String(error.message ?? error).split("\n").slice(0, 4).join("\n      "));
  }
}
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

/* ---------------- Groq mock ---------------- */

const chatCalls = [];
const visionCalls = [];
let behaviour = { mode: "ok", delayMs: 0 };
const MODELS_AVAILABLE = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "minimaxai/minimax-m2.7"]; // muse-spark deliberately missing
const EMOTICONS = [":3", ":>", "UWU", "TWT", "^^", "hehe", ":D"];

function sse(content) {
  const pieces = content.match(/[\s\S]{1,12}/g) ?? [];
  const events = pieces.map((piece) => ({ choices: [{ delta: { content: piece }, finish_reason: null }] }));
  events.push({ choices: [{ delta: {}, finish_reason: "stop" }] });
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
}

async function installMock(context) {
  await context.route("https://api.groq.com/**", async (route) => {
    const request = route.request();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });

    if (request.url().endsWith("/models")) {
      return route.fulfill({
        status: 200,
        headers: { ...cors, "content-type": "application/json" },
        body: JSON.stringify({ data: MODELS_AVAILABLE.map((id) => ({ id })) }),
      });
    }

    const body = JSON.parse(request.postData() ?? "{}");
    const hasImage = body.messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === "image_url"));

    if (hasImage) {
      const prompt = body.messages[0].content.find((p) => p.type === "text").text;
      visionCalls.push({ model: body.model, ocr: prompt.includes("OCR stage"), authorization: request.headers()["authorization"] });
      const text = prompt.includes("OCR stage")
        ? "SCANNED PAGE TEXT: the zebra migration crosses the river."
        : "## Overview\nA solid red square.\n## Visible text\nNone\n## Layout and details\nUniform red fill, 16x16.\n## Charts and diagrams\nNone";
      return route.fulfill({
        status: 200,
        headers: { ...cors, "content-type": "application/json" },
        body: JSON.stringify({ choices: [{ message: { content: text } }] }),
      });
    }

    const system = String(body.messages[0].content);
    const call = { model: body.model, system, messages: body.messages.slice(1), params: body };
    chatCalls.push(call);

    if (behaviour.delayMs) await new Promise((resolve) => setTimeout(resolve, behaviour.delayMs));
    const errors = {
      401: { error: { message: "Invalid API Key", code: "invalid_api_key" } },
      404: { error: { message: "The model does not exist", code: "model_not_found" } },
      429: { error: { message: "Rate limit reached. Please try again in 9s." } },
    };
    if (errors[behaviour.mode]) {
      const status = Number(behaviour.mode);
      return route.fulfill({ status, headers: { ...cors, "content-type": "application/json", ...(status === 429 ? { "retry-after": "9" } : {}) }, body: JSON.stringify(errors[status]) });
    }

    const emoticon = system.match(/For this reply use: (\S+)/)?.[1] ?? "";
    const reply =
      `<think>hidden reasoning</think>Model **${body.model}** here. Attachments in context: ${/## Attached files/.test(system)}.\n\n` +
      "| col | val |\n|---|---|\n| a | 1 |\n\n```python\nprint('hi')\n```\n\nInline math $E=mc^2$ and a [link](https://example.com).\n\n" +
      `Done ${emoticon}`;
    return route.fulfill({ status: 200, headers: { ...cors, "content-type": "text/event-stream" }, body: sse(reply) });
  });
}

/* ---------------- Helpers ---------------- */

const lastAssistant = (page) => page.locator('article[data-role="assistant"]').last();
async function send(page, text) {
  await page.locator("main textarea").fill(text);
  await page.getByRole("button", { name: "Send message", exact: true }).click();
}
let settledCalls = 0;
async function until(predicate, timeout = 20000) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout) throw new Error("timed out waiting for a request");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
/** Wait for exactly one new chat request to be made and its reply to finish. */
async function waitIdle(page) {
  await until(() => chatCalls.length > settledCalls);
  await page.getByRole("button", { name: "Stop generating" }).waitFor({ state: "hidden", timeout: 20000 });
  settledCalls = chatCalls.length;
}
async function openSettings(page, tab) {
  await page.getByRole("button", { name: "Settings", exact: true }).first().click();
  if (tab) await page.getByRole("tab", { name: tab }).click();
}
async function closeDialog(page) {
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" }).catch(() => undefined);
}
async function attach(page, files) {
  await page.locator('input[type="file"]').setInputFiles(files);
}
const text = (name, content) => ({ name, mimeType: "text/plain", buffer: Buffer.from(content) });

/* ---------------- Run ---------------- */

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
await installMock(context);
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => message.type() === "error" && consoleErrors.push(message.text()));
page.on("pageerror", (error) => consoleErrors.push(String(error)));

await step("loads with the empty state and asks for an API key", async () => {
  await page.goto(BASE);
  await page.getByText("Add your Groq API key to begin").waitFor();
  await page.screenshot({ path: `${SHOTS}/01-no-key.png` });
  assert(await page.getByRole("button", { name: "Send message" }).isDisabled(), "send must be disabled without a key");
});

await step("API key: saved, masked, never shown in full", async () => {
  await page.getByRole("button", { name: "Open API key settings" }).click();
  await page.locator('input[name="groq-api-key"]').fill("gsk_TESTKEY1234567890abcd");
  await page.getByRole("button", { name: "Save key" }).click();
  const body = await page.locator("dialog[open]").innerText();
  assert(body.includes("gsk_••••••••abcd"), "masked key shown");
  assert(!body.includes("TESTKEY1234567890"), "full key must never be shown");
  assert((await page.locator('input[name="groq-api-key"]').inputValue()) === "", "input cleared after save");
  await page.getByRole("button", { name: "Test connection" }).click();
  await page.getByText("Connected. 3 models are available to this key.").waitFor();
  await page.screenshot({ path: `${SHOTS}/02-api-settings.png` });
});

await step("model availability is reported honestly (no silent replacement)", async () => {
  await page.getByRole("tab", { name: "Assistants" }).click();
  await page.getByRole("button", { name: "Check availability" }).click();
  await page.getByText("Available", { exact: true }).first().waitFor();
  await page.locator('dialog[open] button[aria-pressed]', { hasText: "Coder" }).click();
  await page.getByText("Not available for this key").first().waitFor();
  await page.screenshot({ path: `${SHOTS}/03-assistants-settings.png` });
});

await step("system prompt: edit, save, restore default", async () => {
  const area = page.getByLabel("System prompt");
  const original = await area.inputValue();
  assert(original.startsWith("You are Coder"), "Coder default prompt shown");
  await area.fill("You are Coder, but speak like a pirate.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Saved.").waitFor();
  await page.getByRole("button", { name: "Restore default" }).click();
  assert((await area.inputValue()) === original, "default restored");
  await area.fill("You are Coder, but speak like a pirate.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await closeDialog(page);
});

await step("Mate: streams a reply with rendered Markdown, code copy button, math, hidden <think>", async () => {
  await send(page, "Hello Mate");
  await waitIdle(page);
  const reply = lastAssistant(page);
  const content = await reply.locator(".prose-puro").innerText();
  assert(content.includes("Model minimaxai/minimax-m2.7 here"), "Mate uses its own model id: " + content.slice(0, 80));
  assert(!content.includes("hidden reasoning") && !content.includes("<think>"), "thinking hidden");
  assert((await reply.locator("table th").count()) === 2, "table rendered");
  assert((await reply.locator(".code-block").count()) === 1, "code block rendered");
  assert((await reply.locator(".hljs-built_in, .hljs-string").count()) > 0, "syntax highlighted");
  assert((await reply.locator(".katex").count()) > 0, "math rendered");
  assert((await reply.locator('a[href="https://example.com"]').count()) === 1, "link rendered");
  assert(!content.includes("|---|") && !content.includes("```"), "no raw markdown");
  assert(/(:3|:>|UWU|TWT|\^\^|hehe|:D)$/.test(content.trim().split("\n").pop().trim()), "ends with an emoticon: " + content.slice(-20));
  await page.screenshot({ path: `${SHOTS}/04-chat-mate.png` });
});

await step("copy code block and copy reply", async () => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  await lastAssistant(page).getByRole("button", { name: "Copy code" }).click();
  assert((await page.evaluate(() => navigator.clipboard.readText())) === "print('hi')", "code copied exactly");
  await lastAssistant(page).getByRole("button", { name: "Copy reply" }).click();
  assert((await page.evaluate(() => navigator.clipboard.readText())).includes("Model **minimaxai"), "reply copied");
});

await step("switching assistants keeps messages and uses the right model + edited prompt", async () => {
  await page.locator("header button[aria-pressed]", { hasText: "Coder" }).click();
  await send(page, "Hello Coder");
  await waitIdle(page);
  const call = chatCalls.at(-1);
  assert(call.model === "meta-models/muse-spark-open", "Coder model id " + call.model);
  assert(call.system.startsWith("You are Coder, but speak like a pirate."), "edited prompt used");
  assert(call.messages.length === 3 && call.messages[0].content === "Hello Mate", "history preserved across assistants");
  const names = await page.locator('article[data-role="assistant"] p span.font-bold').allInnerTexts();
  assert(names.join(",") === "Mate,Coder", "each reply keeps its own assistant identity: " + names);
  assert(chatCalls.at(-1).params.stream === true, "streaming requested");
});

await step("emoticons rotate across replies", async () => {
  const used = chatCalls.map((call) => call.system.match(/For this reply use: (\S+)/)?.[1]);
  assert(used.length >= 2 && new Set(used).size === used.length, "distinct emoticons: " + used);
  assert(used.every((emoticon) => EMOTICONS.includes(emoticon)), "from the approved list");
});

await step("regenerate replaces the last reply", async () => {
  const before = chatCalls.length;
  await lastAssistant(page).getByRole("button", { name: "Regenerate" }).click();
  await waitIdle(page);
  assert(chatCalls.length === before + 1, "one new request");
  assert((await page.locator('article[data-role="assistant"]').count()) === 2, "still two replies");
});

await step("files: TXT + CSV + DOCX + XLSX + PNG + PDF (with scanned page) are all processed", async () => {
  await page.locator("header button[aria-pressed]", { hasText: "Sage" }).click();
  await attach(page, [
    text("notes.txt", "The launch code word is PINEAPPLE.\n\nSecond paragraph."),
    text("people.csv", 'name,city\n"Doe, Jane",Paris\nSam,Hanoi\n'),
    { name: "plan.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: await makeDocx() },
    { name: "book.xlsx", mimeType: "application/vnd.ms-excel", buffer: await makeXlsx() },
    { name: "red.png", mimeType: "image/png", buffer: makePng() },
    { name: "scan.pdf", mimeType: "application/pdf", buffer: makePdf() },
  ]);
  await page.screenshot({ path: `${SHOTS}/05-processing.png` });
  // 6 chips must all reach "Ready"
  await page.waitForFunction(() => document.querySelectorAll("ul li").length >= 6 && [...document.querySelectorAll("ul li")].filter((li) => li.textContent.includes("Ready")).length === 6, null, { timeout: 40000 });
  await page.screenshot({ path: `${SHOTS}/06-ready.png` });
  assert(visionCalls.length === 2, "vision used for the image and for the scanned PDF page only: " + visionCalls.length);
  assert(visionCalls.every((call) => call.model === "qwen/qwen3.8-27b"), "internal vision model id");
  assert(visionCalls.some((call) => call.ocr) && visionCalls.some((call) => !call.ocr), "image + OCR both ran");
});

await step("selected assistant (Sage) receives ALL file contents", async () => {
  await send(page, "Compare everything I attached");
  await waitIdle(page);
  const call = chatCalls.at(-1);
  assert(call.model === "openai/gpt-oss-120b", "answered by Sage's model");
  for (const needle of ["PINEAPPLE", "| row | name | city |", "Doe, Jane", "Project Heron", "giraffe budget", "| Leaves | 1200 |", "Narnia", "4242", "Costs", "red square", "Hello PDF page one", "SCANNED PAGE TEXT", "[page 2]"]) {
    assert(call.system.includes(needle), `context contains "${needle}"`);
  }
  assert(call.system.includes("sheets: Sales, Costs"), "multi-sheet info");
  assert(call.messages.at(-1).content.includes("[Attached files: notes.txt, people.csv, plan.docx, book.xlsx, red.png, scan.pdf]"), "message lists its attachments");
  assert(!call.system.includes("too large"), "small files are not truncated");
  assert(call.params.include_reasoning === false && call.params.reasoning_effort === "medium", "Sage request params");
  await page.screenshot({ path: `${SHOTS}/07-after-files.png` });
});

await step("follow-up with another assistant still sees earlier files", async () => {
  await page.locator(`header button[aria-pressed][title^="Research"]`).click();
  await send(page, "What was the code word?");
  await waitIdle(page);
  const call = chatCalls.at(-1);
  assert(call.model === "qwen/qwen3.8-27b" && call.params.reasoning_format === "hidden", "Muse model + params");
  assert(call.system.includes("PINEAPPLE") && call.system.includes("SCANNED PAGE TEXT"), "files persisted in context");
});

await step("file errors are clear: unsupported, empty, corrupted", async () => {
  await attach(page, [
    text("virus.exe", "MZ"),
    text("empty.txt", ""),
    { name: "legacy.doc", mimeType: "application/msword", buffer: Buffer.from("this is not a real word document at all") },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('li [role="alert"]').length === 3, null, { timeout: 20000 });
  const alerts = await page.locator('li [role="alert"]').allInnerTexts();
  assert(alerts.some((a) => a.includes("isn't a supported file type")), "unsupported: " + alerts);
  assert(alerts.some((a) => a.includes("is empty")), "empty");
  assert(alerts.some((a) => a.includes("damaged")), "corrupted .doc via server extractor");
  await page.screenshot({ path: `${SHOTS}/08-file-errors.png` });
  for (const label of ["virus.exe", "empty.txt", "legacy.doc"]) await page.getByRole("button", { name: `Remove ${label}` }).click();
});

await step("Files dialog lists persisted attachments with extracted content, notes, and removal", async () => {
  await page.getByRole("button", { name: /Files/ }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByText("notes.txt").waitFor();
  assert((await dialog.locator("li.rounded-card").count()) === 6, "6 files listed");
  await dialog.getByRole("button", { name: "Show extracted content" }).first().click();
  assert((await dialog.locator("pre").first().innerText()).includes("PINEAPPLE"), "extracted text visible");
  await page.screenshot({ path: `${SHOTS}/09-files-dialog.png` });
  await closeDialog(page);
});

await step("persistence: history, messages and attachments survive a reload", async () => {
  await page.reload();
  await page.locator('article[data-role="assistant"]').first().waitFor();
  assert((await page.locator("article").count()) >= 8, "messages restored");
  assert((await page.locator("aside nav li").count()) === 1, "conversation in sidebar");
  const before = chatCalls.length;
  await send(page, "After reload: what is in people.csv?");
  await waitIdle(page);
  const call = chatCalls[before];
  assert(call.system.includes("Doe, Jane") && call.system.includes("PINEAPPLE"), "attachments restored from IndexedDB into context");
  assert(call.messages.length >= 9, "full history sent");
});

await step("large documents use retrieval and say so", async () => {
  const filler = Array.from({ length: 400 }, (_, i) => `Paragraph ${i}: ${"lorem ipsum dolor sit amet ".repeat(30)}`);
  filler[257] = "Paragraph 257: the secret migration route of the okapi crosses the Congo river.";
  await page.getByRole("button", { name: "New chat" }).click();
  await attach(page, [text("big.txt", filler.join("\n\n"))]);
  await page.waitForFunction(() => document.body.innerText.includes("Ready"));
  await send(page, "Where does the okapi migration route cross?");
  await waitIdle(page);
  const call = chatCalls.at(-1);
  assert(call.system.includes("too large to include in full"), "partial notice");
  assert(call.system.includes("okapi crosses the Congo river"), "relevant section retrieved");
  assert(call.system.length < 60000, "context bounded: " + call.system.length);
});

await step("errors: invalid key, model unavailable, rate limit, with retry", async () => {
  await page.getByRole("button", { name: "New chat" }).click();
  behaviour = { mode: "401", delayMs: 0 };
  await send(page, "x");
  await page.getByText("Groq didn't accept your API key").waitFor();
  await page.getByRole("button", { name: "Open API key settings" }).last().waitFor();
  behaviour = { mode: "404", delayMs: 0 };
  await lastAssistant(page).getByRole("button", { name: "Try again" }).click();
  await page.getByText(/The model “.+” isn't available for your Groq account/).waitFor();
  assert((await page.getByText("Puro won't switch to a different model on its own").count()) === 1, "no silent fallback message");
  behaviour = { mode: "429", delayMs: 0 };
  await lastAssistant(page).getByRole("button", { name: "Try again" }).click();
  await page.getByText("Please try again in about 9 seconds").waitFor();
  await page.screenshot({ path: `${SHOTS}/10-errors.png` });
  behaviour = { mode: "ok", delayMs: 0 };
  settledCalls = chatCalls.length;
  await lastAssistant(page).getByRole("button", { name: "Try again" }).click();
  await waitIdle(page);
  assert((await lastAssistant(page).innerText()).includes("here."), "recovers after retry");
});

await step("stop generation", async () => {
  behaviour = { mode: "ok", delayMs: 4000 };
  await send(page, "slow one");
  await page.getByRole("button", { name: "Stop generating" }).click();
  await page.getByText("Generation stopped.").waitFor();
  settledCalls = chatCalls.length;
  assert(await page.getByRole("button", { name: "Send message" }).isVisible(), "send button back");
  behaviour = { mode: "ok", delayMs: 0 };
});

await step("rename and delete conversations", async () => {
  const item = page.locator("aside nav li").first();
  await item.hover();
  await item.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("Conversation name").fill("My renamed chat");
  await page.keyboard.press("Enter");
  await page.getByText("My renamed chat").waitFor();
  await page.reload();
  await page.getByText("My renamed chat").waitFor();
  const target = page.locator("aside nav li", { hasText: "My renamed chat" });
  await target.hover();
  await target.getByRole("button", { name: "Delete" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: "Delete" }).click();
  await page.getByText("My renamed chat").waitFor({ state: "detached" });
});

await step("themes: all 8 apply instantly in light and dark and persist", async () => {
  await openSettings(page);
  for (const theme of ["Vanilla", "Sage", "Lavender", "Midnight", "Mocha", "Sakura", "Mono", "Cloud"]) {
    await page.locator("dialog[open] button[aria-pressed]", { hasText: theme }).click();
    const attr = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(attr === theme.toLowerCase(), "theme attr " + attr);
    for (const mode of ["Light", "Dark"]) {
      await page.getByRole("radio", { name: mode, exact: true }).click();
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert(bg !== "rgba(0, 0, 0, 0)", "background applied");
      await page.screenshot({ path: `${SHOTS}/theme-${theme.toLowerCase()}-${mode.toLowerCase()}.png` });
    }
  }
  await page.locator("dialog[open] button[aria-pressed]", { hasText: "Lavender" }).click();
  await page.getByRole("radio", { name: "Dark", exact: true }).click();
  await page.getByRole("radio", { name: "Compact" }).click();
  await page.getByRole("button", { name: "#3e63a8" }).click();
  assert((await page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"))) === "#3e63a8", "custom accent applied");
  await closeDialog(page);
  await page.reload();
  const state = await page.evaluate(() => ({ ...document.documentElement.dataset, accent: document.documentElement.style.getPropertyValue("--accent") }));
  assert(state.theme === "lavender" && state.mode === "dark" && state.density === "compact" && state.accent === "#3e63a8", "persisted: " + JSON.stringify(state));
});

await step("System appearance follows the OS preference", async () => {
  await openSettings(page);
  await page.getByRole("radio", { name: "System", exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.mode === "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => document.documentElement.dataset.mode === "light");
  await closeDialog(page);
});

/* ---------------- i18n + responsive ---------------- */

const LANGS = [
  ["en", "English"], ["vi", "Tiếng Việt"], ["th", "ไทย"], ["ru", "Русский"], ["es", "Español"],
  ["fr", "Français"], ["de", "Deutsch"], ["ja", "日本語"], ["ko", "한국어"], ["zh-CN", "简体中文"],
];
async function overflowReport(p) {
  return p.evaluate(() => {
    const issues = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) issues.push("page scrolls horizontally");
    for (const el of document.querySelectorAll("button, h1, h2, h3, label, p, span")) {
      const style = getComputedStyle(el);
      if (style.display === "inline" || el.closest("dialog:not([open])") || !el.offsetParent) continue;
      if (el.scrollWidth > el.clientWidth + 2 && style.overflowX === "visible" && el.textContent.trim().length > 0) {
        issues.push(`${el.tagName}:${el.textContent.trim().slice(0, 30)}`);
      }
    }
    const raw = [...document.querySelectorAll("body *")].filter((el) => el.children.length === 0 && /^(common|sidebar|conversation|header|assistant|empty|composer|message|code|files|stage|errors|warnings|settings|theme)\.[a-zA-Z.]+$/.test(el.textContent.trim())).map((el) => el.textContent.trim());
    if (raw.length) issues.push("raw keys: " + raw.join(","));
    return issues;
  });
}

for (const [viewportName, viewport] of [["desktop", { width: 1280, height: 860 }], ["mobile", { width: 390, height: 844 }]]) {
  await page.setViewportSize(viewport);
  for (const [id, native] of LANGS) {
    await step(`i18n ${id} @ ${viewportName}: switch, render, no overflow or raw keys`, async () => {
      await page.goto(BASE);
      await page.locator("main textarea").waitFor();
      // Language-independent selectors: the interface language persists between iterations.
      if (viewportName === "mobile") await page.locator("header button.md\\:hidden").click();
      await page.locator("aside footer button").first().click();
      await page.locator("dialog[open] select").selectOption(id);
      assert((await page.evaluate(() => document.documentElement.lang)) === id, "html lang");
      assert((await page.locator("dialog[open] select option:checked").innerText()) === native, "native name");
      let issues = await overflowReport(page);
      await page.screenshot({ path: `${SHOTS}/i18n-${id}-${viewportName}-settings.png` });
      for (const tab of await page.locator('dialog[open] [role="tab"]').all()) {
        await tab.click();
        issues = issues.concat(await overflowReport(page));
      }
      await closeDialog(page);
      assert(issues.length === 0, "layout issues: " + [...new Set(issues)].join(" | "));
    });
  }
}

await step("language persists and is independent of conversation language", async () => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(BASE);
  const placeholder = await page.locator("main textarea").getAttribute("placeholder");
  assert(placeholder.includes("给"), "Chinese interface persisted: " + placeholder);
  const before = chatCalls.length;
  settledCalls = before;
  await page.locator("main textarea").fill("Hello in English even though the UI is Chinese");
  await page.getByRole("button", { name: "发送消息" }).click();
  await waitIdle(page);
  const system = chatCalls[before].system;
  assert(system.includes("language of the user's latest message") && !system.includes("简体中文"), "reply language follows the user, not the UI");
});

await step("first visit detects the browser language", async () => {
  const fresh = await browser.newContext({ locale: "vi-VN" });
  await installMock(fresh);
  const p = await fresh.newPage();
  await p.goto(BASE);
  await p.getByText("Hôm nay mình cùng nghĩ về điều gì nhỉ?").waitFor();
  await fresh.close();
});

await step("mobile layout: drawer sidebar, composer, header", async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE);
  await page.locator("main textarea").waitFor();
  await page.screenshot({ path: `${SHOTS}/mobile-chat.png` });
  await page.getByRole("button", { name: "打开侧边栏" }).click();
  await page.waitForTimeout(450); // let the drawer finish sliding in
  await page.screenshot({ path: `${SHOTS}/mobile-sidebar.png` });
  assert(await page.locator("aside").isVisible(), "drawer visible");
});

await step("no console errors during the whole run", async () => {
  const relevant = consoleErrors.filter((e) => !/Failed to load resource/.test(e));
  assert(relevant.length === 0, relevant.slice(0, 3).join(" | "));
});

await browser.close();
const failed = results.filter(([ok]) => !ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
