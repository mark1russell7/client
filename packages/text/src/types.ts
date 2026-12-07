/**
 * The input and output schemas of the procedures of this package.
 *
 * `mark procedure new` adds the types of each new procedure here. Each schema has an explicit
 * type, because the build uses `isolatedDeclarations`.
 */

import * as z from "zod";

// =============================================================================
// Shared shapes
// =============================================================================

/** One source text: its id, its text and the name that a citation shows. */
export interface TextSource {
  /** The id of the source, unique in the list. */
  id: string;
  /** The plain text of the source. */
  text: string;
  /** The name that a citation shows, for example a file path. The default is the id. */
  source?: string | undefined;
}

export const TextSourceSchema: z.ZodType<TextSource, TextSource> = z.object({
  id: z.string().min(1).describe("The id of the source, unique in the list"),
  text: z.string().describe("The plain text of the source"),
  source: z.string().optional().describe("The name that a citation shows, for example a file path. The default is the id."),
});

// =============================================================================
// text.search: rank the passages of a set of texts for a question with BM25
// =============================================================================

/** The input of `text.search` after the defaults. */
export interface TextSearchArgs {
  query: string;
  sources: TextSource[];
  limit: number;
  maxWords: number;
  overlapWords: number;
}

/** The input of `text.search` as a caller gives it: the fields with a default are optional. */
export interface TextSearchInput {
  /** The question or the search words. */
  query: string;
  /** The texts to search, for example the output of `text.load`. */
  sources: TextSource[];
  /** The most passages in the result. The default is 5. */
  limit?: number | undefined;
  /** The most words of one passage. The default is 120. */
  maxWords?: number | undefined;
  /** The words that a cut of a long paragraph repeats. The default is 0. */
  overlapWords?: number | undefined;
}

export const TextSearchInputSchema: z.ZodType<TextSearchArgs, TextSearchInput> = z.object({
  query: z.string().min(1).describe("The question or the search words"),
  sources: z.array(TextSourceSchema).max(10_000).describe("The texts to search, for example the output of text.load"),
  limit: z.number().int().min(1).max(100).default(5).describe("The most passages in the result"),
  maxWords: z.number().int().min(1).max(2_000).default(120).describe("The most words of one passage"),
  overlapWords: z.number().int().min(0).max(1_999).default(0).describe("The words that a cut of a long paragraph repeats"),
});

/** One hit of `text.search`: a passage of a source with its score and its span. */
export interface TextSearchHit {
  /** The number of the hit in the context, from 1. */
  n: number;
  /** The id of the source. */
  id: string;
  /** The name of the source in a citation. */
  source: string;
  /** The BM25 score: more than 0. */
  score: number;
  /** The text of the passage. */
  text: string;
  /** The code unit of the start of the passage in the source text. */
  start: number;
  /** The code unit after the end of the passage in the source text. */
  end: number;
}

export const TextSearchHitSchema: z.ZodType<TextSearchHit> = z.object({
  n: z.number().int().describe("The number of the hit in the context, from 1"),
  id: z.string().describe("The id of the source"),
  source: z.string().describe("The name of the source in a citation"),
  score: z.number().describe("The BM25 score: more than 0"),
  text: z.string().describe("The text of the passage"),
  start: z.number().int().describe("The code unit of the start of the passage in the source text"),
  end: z.number().int().describe("The code unit after the end of the passage in the source text"),
});

/** The output of `text.search`. */
export interface TextSearchOutput {
  /** The best passages, best first. */
  hits: TextSearchHit[];
  /** The hits as numbered text for a prompt. */
  context: string;
  /** The count of the passages that the search ranked. */
  passages: number;
}

export const TextSearchOutputSchema: z.ZodType<TextSearchOutput> = z.object({
  hits: z.array(TextSearchHitSchema).describe("The best passages, best first. A passage with no word of the query is not a hit."),
  context: z.string().describe("The hits as numbered text for a prompt: [n] source, then the passage. Empty when there is no hit."),
  passages: z.number().int().describe("The count of the passages that the search ranked"),
});

// =============================================================================
// text.load: read the text files of a folder as sources
// =============================================================================

/** The input of `text.load` after the defaults. */
export interface TextLoadArgs {
  folder: string;
  include: string[];
  ignore: string[];
  maxFiles: number;
  maxBytes: number;
}

/** The input of `text.load` as a caller gives it: the fields with a default are optional. */
export interface TextLoadInput {
  /** The folder to read. */
  folder: string;
  /** The glob patterns of the files, from the folder. The default is `**\/*.md` and `**\/*.txt`. */
  include?: string[] | undefined;
  /** The glob patterns of the files to leave out. */
  ignore?: string[] | undefined;
  /** The most files. The default is 1000. */
  maxFiles?: number | undefined;
  /** The most bytes of all the files. The default is 20000000. */
  maxBytes?: number | undefined;
}

export const TextLoadInputSchema: z.ZodType<TextLoadArgs, TextLoadInput> = z.object({
  folder: z.string().min(1).describe("The folder to read"),
  include: z.array(z.string().min(1)).min(1).default(["**/*.md", "**/*.txt"]).describe("The glob patterns of the files, from the folder"),
  ignore: z.array(z.string().min(1)).default([]).describe("The glob patterns of the files to leave out"),
  maxFiles: z.number().int().min(1).max(10_000).default(1_000).describe("The most files. More files is an error."),
  maxBytes: z.number().int().min(1).max(100_000_000).default(20_000_000).describe("The most bytes of all the files. More bytes is an error."),
});

/** The output of `text.load`. */
export interface TextLoadOutput {
  /** One source for each file, in the order of the paths. */
  sources: TextSource[];
  /** The count of the bytes of all the files. */
  bytes: number;
}

export const TextLoadOutputSchema: z.ZodType<TextLoadOutput> = z.object({
  sources: z.array(TextSourceSchema).describe("One source for each file, in the order of the paths. The id is the path from the folder, with /."),
  bytes: z.number().int().describe("The count of the bytes of all the files"),
});
