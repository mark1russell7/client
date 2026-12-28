/**
 * The hand-written procedures of a word index: `text.wordIndex.open`, `.set`, `.delete` and `.search`.
 *
 * The class `WordIndex` of `@mark1russell7/text/word-index` is an object with a state, so `text.wordIndex.open` gives a handle,
 * and the other procedures take it. The index stays in the memory of the host. The generic procedure `handle.close` removes it,
 * and so does the end of the session, of the connection or of the call.
 *
 * - A change of one document costs the words of that document, not a new index.
 * - A call of `text.wordIndex.set` puts all of its documents into the index, or none of them.
 * - An index has a limit of words, so a caller cannot fill the memory of the host.
 */

import { compareCodePoints } from "@mark1russell7/text/order";
import { searchTerms, WordIndex, wordCounts } from "@mark1russell7/text/word-index";
import { createProcedure, HANDLE_KEYWORD, HandleError, handleScopeOf, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import * as z from "zod";
import { observed, WORD_INDEX_ATTRIBUTES } from "./telemetry.js";

/** The kind of the handle of a word index. */
export const WORD_INDEX_HANDLE = "@mark1russell7/text/word-index#WordIndex";

/** The most words of one index. Each different word of each document counts one time, and a document with no word counts as one. */
export const WORD_INDEX_MAX_WORDS = 2_000_000;

/** The most characters of a search that the index reads. */
const QUERY_MAX = 1_000;

/** An index, and the count of the words of each document. The count of a document that goes away leaves the sum. */
interface OpenIndex {
  readonly index: WordIndex;
  readonly sizes: Map<string, number>;
  total: number;
}

/** The handle of a word index in JSON. */
export interface WordIndexRef {
  /** The id of the handle. `text.wordIndex.open` gives it. */
  handle: string;
}

/** One text of a document. */
export interface WordIndexText {
  text: string;
  /** Each word of the text counts this many times. The default is 1. */
  weight?: number | undefined;
}

/** One document of a word index. */
export interface WordIndexDocument {
  /** The id of the document. A document with an id that the index has takes its place. */
  id: string;
  /** The group of the document. The default is the empty text. */
  group?: string | undefined;
  /** The texts of the document, for example its title with a large weight and its body. */
  texts: WordIndexText[];
}

/** The input of `text.wordIndex.set`. */
export interface WordIndexSetInput {
  index: WordIndexRef;
  documents: WordIndexDocument[];
}

/** The input of `text.wordIndex.delete`. */
export interface WordIndexDeleteInput {
  index: WordIndexRef;
  ids: string[];
}

/** The input of `text.wordIndex.search`. */
export interface WordIndexSearchInput {
  index: WordIndexRef;
  /** The words of the search. A document agrees when it has each of them. */
  query: string;
  /** The groups that the search reads. With none, it reads each group. */
  groups?: string[] | undefined;
  /** True when a word with a typo also agrees. The default is false. */
  near?: boolean | undefined;
  /** The most hits. The default is 20. */
  limit?: number | undefined;
}

/** The output of `text.wordIndex.set`: the documents of the index after the call. */
export interface WordIndexSetOutput {
  documents: number;
}

/** The output of `text.wordIndex.delete`. */
export interface WordIndexDeleteOutput {
  /** The documents that the call removed. An id that the index does not have is not one of them. */
  deleted: number;
  /** The documents of the index after the call. */
  documents: number;
}

/** One hit of `text.wordIndex.search`. */
export interface WordIndexHit {
  id: string;
  group: string;
  /** The BM25 score: more is a better agreement. */
  score: number;
}

/** The output of `text.wordIndex.search`. */
export interface WordIndexSearchOutput {
  /** The best documents, best first. Two documents with the same score have the order of their ids. */
  hits: WordIndexHit[];
  /** The documents that agree with the search. It is more than the count of the hits when the limit cut the list. */
  found: number;
  /** The documents that the search read. */
  searched: number;
}

const id = z.string().min(1).max(1_000);
const group = z.string().max(1_000);
const documents = z.number().int().describe("The documents of the index after the call");
const index: z.ZodType<WordIndexRef, WordIndexRef> = z
  .strictObject({ handle: z.string().min(1).describe("The id of the handle. The procedure text.wordIndex.open gives it") })
  .meta({ [HANDLE_KEYWORD]: WORD_INDEX_HANDLE })
  .describe("The handle of the word index, from text.wordIndex.open");

const OpenInputSchema: z.ZodType<Record<string, never>, Record<string, never>> = z.strictObject({}) as z.ZodType<Record<string, never>, Record<string, never>>;
const OpenOutputSchema: z.ZodType<WordIndexRef> = z.object({ handle: z.string().describe("The id of the handle. Give it to the other procedures of text.wordIndex as index, and close it with handle.close") });

/** The input schema of `text.wordIndex.set`. */
export const WordIndexSetInputSchema: z.ZodType<WordIndexSetInput, WordIndexSetInput> = z.object({
  index,
  documents: z
    .array(
      z.object({
        id: id.describe("The id of the document. It takes the place of a document with the same id"),
        group: group.optional().describe("The group of the document. A search can read some groups only"),
        texts: z
          .array(
            z.object({
              text: z.string().max(1_000_000).describe("The text"),
              weight: z.number().min(1).max(1_000).optional().describe("Each word of the text counts this many times. The default is 1"),
            }),
          )
          .max(100)
          .describe("The texts of the document, for example its title with a large weight and its body"),
      }),
    )
    .min(1)
    .max(1_000)
    .describe("The documents. The index takes all of them or none of them"),
});

/** The output schema of `text.wordIndex.set`. */
export const WordIndexSetOutputSchema: z.ZodType<WordIndexSetOutput> = z.object({ documents });

/** The input schema of `text.wordIndex.delete`. */
export const WordIndexDeleteInputSchema: z.ZodType<WordIndexDeleteInput, WordIndexDeleteInput> = z.object({ index, ids: z.array(id).min(1).max(10_000).describe("The ids of the documents to remove") });

/** The output schema of `text.wordIndex.delete`. */
export const WordIndexDeleteOutputSchema: z.ZodType<WordIndexDeleteOutput> = z.object({
  deleted: z.number().int().describe("The documents that the call removed. An id that the index does not have is not one of them"),
  documents,
});

/** The input schema of `text.wordIndex.search`. */
export const WordIndexSearchInputSchema: z.ZodType<WordIndexSearchInput, WordIndexSearchInput> = z.object({
  index,
  query: z.string().min(1).max(QUERY_MAX).describe("The words of the search. A document agrees when it has each word, or a longer word with the same start"),
  groups: z.array(group).max(1_000).optional().describe("The groups that the search reads. With none, it reads each group"),
  near: z.boolean().optional().describe("True when a word with a typo also agrees. The default is false"),
  limit: z.number().int().min(1).max(1_000).optional().describe("The most hits. The default is 20"),
});

/** The output schema of `text.wordIndex.search`. */
export const WordIndexSearchOutputSchema: z.ZodType<WordIndexSearchOutput> = z.object({
  hits: z
    .array(z.object({ id: z.string().describe("The id of the document"), group: z.string().describe("The group of the document"), score: z.number().describe("The BM25 score: more is a better agreement") }))
    .describe("The best documents, best first. Two documents with the same score have the order of their ids"),
  found: z.number().int().describe("The documents that agree with the search, also the ones after the limit"),
  searched: z.number().int().describe("The documents that the search read"),
});

/** This function gives the index of a handle, from the scope of the caller. */
const indexOf = (ref: WordIndexRef, ctx: ProcedureContext): OpenIndex => handleScopeOf(ctx).get<OpenIndex>(ref, WORD_INDEX_HANDLE);

/** This function puts documents into an index. It refuses all of them when the index then has too many words. */
function setDocuments(open: OpenIndex, documentsOfCall: readonly WordIndexDocument[]): void {
  // The last document with an id is the one that stays.
  const next = new Map(documentsOfCall.map((one) => [one.id, { group: one.group ?? "", counts: wordCounts(one.texts.map(({ text, weight = 1 }) => ({ text, weight }))) }]));
  let total = open.total;
  for (const [key, { counts }] of next) total += Math.max(1, counts.size) - (open.sizes.get(key) ?? 0);
  if (total > WORD_INDEX_MAX_WORDS) {
    throw new HandleError("RATE_LIMITED", `The index then has ${String(total)} words, more than its limit of ${String(WORD_INDEX_MAX_WORDS)}. It took none of the documents. Remove documents with text.wordIndex.delete, or open a second index.`);
  }
  for (const [key, { group: own, counts }] of next) {
    open.index.set(key, own, counts);
    open.sizes.set(key, Math.max(1, counts.size));
  }
  open.total = total;
}

/** This function removes documents, and gives the count of the documents that the index had. */
function deleteDocuments(open: OpenIndex, ids: readonly string[]): number {
  let deleted = 0;
  for (const key of ids) {
    if (!open.index.delete(key)) continue;
    open.total -= open.sizes.get(key) ?? 0;
    open.sizes.delete(key);
    deleted += 1;
  }
  return deleted;
}

const openProcedure: AnyProcedure = createProcedure()
  .path(["text", "wordIndex", "open"])
  .input(OpenInputSchema)
  .output(OpenOutputSchema)
  .meta({
    description: "Open an empty word index in the memory of the host, and give its handle. It ranks documents by their words, and it changes one document at a time",
    output: "json",
    effects: { reads: [], writes: ["handles"], destructive: false, idempotent: false },
  })
  .handler(async (_input, ctx): Promise<WordIndexRef> =>
    observed("text.wordIndex.open", () => {
      const open: OpenIndex = { index: new WordIndex(), sizes: new Map(), total: 0 };
      return { ...handleScopeOf(ctx).open(WORD_INDEX_HANDLE, open) };
    }),
  )
  .build();

const setProcedure: AnyProcedure = createProcedure()
  .path(["text", "wordIndex", "set"])
  .input(WordIndexSetInputSchema)
  .output(WordIndexSetOutputSchema)
  .meta({
    description: "Put documents into a word index, or change them. The cost is the words of these documents, not a new index",
    output: "json",
    effects: { reads: ["handles"], writes: ["handles"], destructive: false, idempotent: true },
  })
  .handler(async (input: WordIndexSetInput, ctx): Promise<WordIndexSetOutput> =>
    observed("text.wordIndex.set", (note) => {
      const open = indexOf(input.index, ctx);
      setDocuments(open, input.documents);
      note({ [WORD_INDEX_ATTRIBUTES.changed]: new Set(input.documents.map((one) => one.id)).size, [WORD_INDEX_ATTRIBUTES.documents]: open.index.size });
      return { documents: open.index.size };
    }),
  )
  .build();

const deleteProcedure: AnyProcedure = createProcedure()
  .path(["text", "wordIndex", "delete"])
  .input(WordIndexDeleteInputSchema)
  .output(WordIndexDeleteOutputSchema)
  .meta({
    description: "Remove documents from a word index by their ids",
    output: "json",
    effects: { reads: ["handles"], writes: ["handles"], destructive: false, idempotent: true },
  })
  .handler(async (input: WordIndexDeleteInput, ctx): Promise<WordIndexDeleteOutput> =>
    observed("text.wordIndex.delete", (note) => {
      const open = indexOf(input.index, ctx);
      const deleted = deleteDocuments(open, input.ids);
      note({ [WORD_INDEX_ATTRIBUTES.changed]: deleted, [WORD_INDEX_ATTRIBUTES.documents]: open.index.size });
      return { deleted, documents: open.index.size };
    }),
  )
  .build();

const searchProcedure: AnyProcedure = createProcedure()
  .path(["text", "wordIndex", "search"])
  .input(WordIndexSearchInputSchema)
  .output(WordIndexSearchOutputSchema)
  .meta({
    description: "Search a word index, and give the ids of the documents that have each word of the search, the best first with BM25",
    output: "json",
    effects: { reads: ["handles"], writes: [], destructive: false, idempotent: true },
  })
  .handler(async ({ index: ref, query, groups, near = false, limit = 20 }: WordIndexSearchInput, ctx): Promise<WordIndexSearchOutput> =>
    observed("text.wordIndex.search", (note) => {
      const open = indexOf(ref, ctx);
      const wanted = groups === undefined ? undefined : new Set(groups);
      const { hits, searched } = open.index.search(searchTerms(query, QUERY_MAX), { near, ...(wanted !== undefined && { groups: (own: string) => wanted.has(own) }) });
      note({ [WORD_INDEX_ATTRIBUTES.searched]: searched, [WORD_INDEX_ATTRIBUTES.found]: hits.length, [WORD_INDEX_ATTRIBUTES.documents]: open.index.size });
      const ranked = hits.sort((a, b) => b.score - a.score || compareCodePoints(a.id, b.id)).slice(0, limit);
      return { hits: ranked.map((hit) => ({ id: hit.id, group: hit.group, score: hit.score })), found: hits.length, searched };
    }),
  )
  .build();

/** The hand-written procedures of a word index, for the module of the package. */
export const wordIndexProcedures: readonly AnyProcedure[] = [openProcedure, setProcedure, deleteProcedure, searchProcedure];
