/**
 * The procedure `text.search`: the passages of a set of texts, ranked for a question with BM25.
 *
 * The function has no I/O. The split, the words and the rank come from `@mark1russell7/text`.
 */

import { bm25Index, bm25Rank } from "@mark1russell7/text/bm25";
import { splitPassages } from "@mark1russell7/text/passage";
import { searchWords } from "@mark1russell7/text/search";
import { TextSearchInputSchema, type TextSearchHit, type TextSearchInput, type TextSearchOutput } from "../../types.js";

/** One passage of the corpus, with its source. */
interface CorpusPassage {
  readonly id: string;
  readonly source: string;
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/**
 * This function ranks the passages of a set of texts for a question. It has no I/O.
 *
 * - It divides each source into passages with `splitPassages`.
 * - It ranks the passages with BM25 over the search words of `searchWords`.
 * - A passage with a score of 0 has no word of the query, so it is not a hit.
 * - Two hits with the same score keep the order of the sources and of the passages.
 * - The context gives each hit as `[n] source`, then its text, for a prompt that cites `[n]`.
 *
 * @param input - The query, the sources, the limit of hits and the size of a passage.
 * @returns The hits, the context and the count of the passages.
 * @throws Error when two sources have the same id.
 */
export async function textSearch(input: TextSearchInput): Promise<TextSearchOutput> {
  const { query, sources, limit, maxWords, overlapWords } = TextSearchInputSchema.parse(input);
  if (overlapWords >= maxWords) throw new RangeError(`text.search: overlapWords is ${String(overlapWords)}. It must be less than maxWords (${String(maxWords)}).`);
  const seen = new Set<string>();
  const corpus: CorpusPassage[] = [];
  for (const each of sources) {
    if (seen.has(each.id)) throw new Error(`text.search: the id ${JSON.stringify(each.id)} is on two sources. Give each source its own id.`);
    seen.add(each.id);
    const source = each.source ?? each.id;
    for (const passage of splitPassages(each.text, { maxWords, overlapWords })) {
      corpus.push({ id: each.id, source, text: passage.text, start: passage.start, end: passage.end });
    }
  }
  const words = searchWords(query);
  if (corpus.length === 0 || words.length === 0) return { hits: [], context: "", passages: corpus.length };
  const index = bm25Index(corpus.map((passage) => searchWords(passage.text)));
  const ranked = bm25Rank(index, words)
    .filter((score) => score.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit);
  const hits: TextSearchHit[] = ranked.map((score, at) => {
    const passage = corpus[score.index] as CorpusPassage;
    return { n: at + 1, id: passage.id, source: passage.source, score: score.score, text: passage.text, start: passage.start, end: passage.end };
  });
  const context = hits.map((hit) => `[${String(hit.n)}] ${hit.source}\n${hit.text}`).join("\n\n");
  return { hits, context, passages: corpus.length };
}
