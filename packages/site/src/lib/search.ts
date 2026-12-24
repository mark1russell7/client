/**
 * The fuzzy search of the command palette. A query matches a text when its characters are in the
 * text in order. The ranks are, from the best: the query at the start of a word, the query as the
 * starts of words (`gst` in `git.status`), the query inside a word (`gst` in `configStamp`), and
 * the characters apart. In one rank, an earlier and a shorter match is better.
 */

const isWordStart = (text: string, at: number): boolean => at === 0 || /[\s./_-]/.test(text[at - 1]!);

/** The index of the first word when the query is the starts of words in order, or -1. */
function wordStarts(query: string, text: string): number {
  const fits = (from: number, at: number): boolean => {
    if (from === query.length) return true;
    for (let i = at; i < text.length; i++) {
      if (!isWordStart(text, i)) continue;
      // Each length of the start of this word can be the correct one
      for (let n = 1; from + n <= query.length && text[i + n - 1] === query[from + n - 1]; n++) if (fits(from + n, i + n)) return true;
    }
    return false;
  };
  for (let i = 0; i < text.length; i++) {
    if (!isWordStart(text, i)) continue;
    for (let n = 1; n <= query.length && text[i + n - 1] === query[n - 1]; n++) if (fits(n, i + n)) return i;
  }
  return -1;
}

/** The score of a query in a text, or null when the text does not match. A higher score is better. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.trim().toLowerCase();
  if (q === "") return 0;
  const t = text.toLowerCase();
  // The place and the length change the order in one rank only
  const cost = (at: number): number => Math.min(at, 200) + Math.min(t.length, 500) * 0.1;
  const inside = t.indexOf(q);
  for (let at = inside; at >= 0; at = t.indexOf(q, at + 1)) if (isWordStart(t, at)) return 1200 + (at === 0 ? 100 : 0) - cost(at);
  const starts = wordStarts(q.replace(/\s+/g, ""), t);
  if (starts >= 0) return 700 - cost(starts);
  if (inside >= 0) return 400 - cost(inside);
  let score = 0;
  let from = 0;
  let previous = -2;
  for (const char of q) {
    if (char === " ") continue;
    const index = t.indexOf(char, from);
    if (index < 0) return null;
    // A character that follows the previous one, or that starts a word, counts more
    if (index === previous + 1) score += 8;
    else if (isWordStart(t, index)) score += 6;
    else score += 1;
    score -= Math.min(index - from, 10) * 0.2;
    previous = index;
    from = index + 1;
  }
  return Math.min(score, 100) - t.length * 0.05;
}

export interface Searchable {
  /** The text that the search reads. */
  text: string;
}

/** The items that match a query, the best first. An empty query keeps the order. */
export function search<T extends Searchable>(items: readonly T[], query: string, limit = 50): T[] {
  if (query.trim() === "") return items.slice(0, limit);
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = fuzzyScore(query, item.text);
    if (score !== null) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((entry) => entry.item);
}
