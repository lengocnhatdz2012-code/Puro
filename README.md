# Puro

A calm personal multi-model AI chat workspace powered by [Groq](https://groq.com).
Created by NSkyman (Ngoc Nhat).

Four assistants share one interface: **Mate** (general), **Coder** (programming), **Sage** (reasoning), **Muse** (research and analysis).
Every assistant can use uploaded images, PDFs, Office documents, spreadsheets and code through one shared file pipeline.

## Run

```bash
npm install
npm run build && npm start      # or: npm run dev
```

Open the app, then **Settings → API key** and paste a Groq key (console.groq.com).
Conversations, files and settings live only in your browser (IndexedDB + localStorage).

> The key is stored in localStorage and sent straight from the browser to Groq. That is convenient,
> **not secure**: anyone with access to the browser or its dev tools can read it. Use a revocable key.

## Where things are configured

| What | Where |
| --- | --- |
| Assistants, model IDs, default system prompts | `src/config/assistants.ts` |
| Internal vision/OCR model | `src/config/groq.ts` |
| Shared tone, language rule, emoticon rotation | `src/config/persona.ts` |
| File limits, chunk sizes, context budgets | `src/config/processing.ts` |
| Theme ids / palettes | `src/config/themes.ts`, `src/app/globals.css` |
| UI strings (10 languages) | `src/i18n/locales/*.ts` (typed against `en.ts`) |

Display names are not API IDs. Model IDs can be overridden in Settings → Assistants, which can also check
which models your key can actually use. Puro never substitutes another model when one is unavailable.

## Architecture

```
src/lib/groq        single Groq client: streaming, abort, retries, typed errors
src/lib/files       universal pipeline: registry -> processors -> chunks -> retrieval -> context
src/lib/chat        prompt assembly (system prompt + shared style + attachment context)
src/lib/storage     IndexedDB (conversations, messages, attachments + original blobs)
src/hooks           chat controller and draft-attachment queue
```

Files are processed once, independent of the selected assistant, then re-attached to the context of every request,
so switching assistants never loses them. Images and scanned PDF pages are read by a separate vision model
(an internal step only); the selected assistant always writes the reply. Large files are chunked and the sections
most relevant to the question are retrieved (BM25); the assistant is told when it only sees excerpts.
Legacy `.doc` files are parsed by `/api/extract/doc` (in memory, nothing stored).

## Tests

```bash
npx tsx --test tests/core.test.ts        # Groq client (mock server), chunking, retrieval, prompts, i18n
node tests/e2e/run.mjs                   # browser e2e with Groq mocked; needs playwright-core + Chromium
```
