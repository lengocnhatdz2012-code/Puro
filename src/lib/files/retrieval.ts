import type { Chunk } from "./types";

/**
 * Lightweight BM25 ranking over chunks, used when attached files are too large
 * to fit in one request. No embeddings or network calls are involved.
 */

const NO_SPACE_SCRIPTS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const match of text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
    const word = match[0];
    if (NO_SPACE_SCRIPTS.test(word)) {
      // Scripts without spaces: index overlapping character pairs.
      const characters = Array.from(word);
      if (characters.length === 1) tokens.push(word);
      for (let i = 0; i < characters.length - 1; i++) tokens.push(characters[i] + characters[i + 1]);
    } else if (word.length > 1 || /\d/.test(word)) {
      tokens.push(word);
    }
  }
  return tokens;
}

/** Page numbers mentioned in a question, e.g. "what is on page 12?" */
export function mentionedPages(query: string): number[] {
  const pages = new Set<number>();
  const patterns = [
    /(?:page|pages|p\.|pg\.?|trang|страниц[аеуы]?|página|pagina|seite|ページ|페이지|หน้า)\s*(\d{1,4})/giu,
    /第\s*(\d{1,4})\s*[页頁]/gu,
  ];
  for (const pattern of patterns) {
    for (const match of query.matchAll(pattern)) pages.add(Number(match[1]));
  }
  return [...pages];
}

export interface RankedChunk<T extends Chunk = Chunk> {
  chunk: T;
  score: number;
}

export function rankChunks<T extends Chunk>(chunks: T[], query: string): RankedChunk<T>[] {
  const queryTerms = [...new Set(tokenize(query))];
  const pages = mentionedPages(query);
  const documents = chunks.map((chunk) => tokenize(`${chunk.ref} ${chunk.text}`));
  const averageLength = documents.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, documents.length) || 1;

  const documentFrequency = new Map<string, number>();
  for (const term of queryTerms) {
    documentFrequency.set(term, documents.filter((tokens) => tokens.includes(term)).length);
  }

  const k1 = 1.5;
  const b = 0.75;
  return chunks.map((chunk, index) => {
    const tokens = documents[index];
    const counts = new Map<string, number>();
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);

    let score = 0;
    for (const term of queryTerms) {
      const frequency = counts.get(term) ?? 0;
      if (frequency === 0) continue;
      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (documents.length - df + 0.5) / (df + 0.5));
      score += (idf * frequency * (k1 + 1)) / (frequency + k1 * (1 - b + (b * tokens.length) / averageLength));
    }
    if (chunk.page !== undefined && pages.includes(chunk.page)) score += 10;
    return { chunk, score };
  });
}
