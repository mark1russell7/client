/**
 * The input and output schemas of the procedures of this package.
 *
 * `mark procedure new` adds the types of each new procedure here.
 */

import * as z from "zod";

// =============================================================================
// Shared shapes
// =============================================================================

/** One source text: its id, its text and the name that a citation shows. */
export const TextSourceSchema = z.object({
  id: z.string().min(1).describe("The id of the source, unique in the list"),
  text: z.string().describe("The plain text of the source"),
  source: z.string().optional().describe("The name that a citation shows, for example a file path. The default is the id."),
});

export type TextSource = z.infer<typeof TextSourceSchema>;

// =============================================================================
// text.search: rank the passages of a set of texts for a question with BM25
// =============================================================================

export const TextSearchInputSchema = z.object({
  query: z.string().min(1).describe("The question or the search words"),
  sources: z.array(TextSourceSchema).max(10_000).describe("The texts to search, for example the output of text.load"),
  limit: z.number().int().min(1).max(100).default(5).describe("The most passages in the result"),
  maxWords: z.number().int().min(1).max(2_000).default(120).describe("The most words of one passage"),
  overlapWords: z.number().int().min(0).max(1_999).default(0).describe("The words that a cut of a long paragraph repeats"),
});

export type TextSearchInput = z.input<typeof TextSearchInputSchema>;

export const TextSearchHitSchema = z.object({
  n: z.number().int().describe("The number of the hit in the context, from 1"),
  id: z.string().describe("The id of the source"),
  source: z.string().describe("The name of the source in a citation"),
  score: z.number().describe("The BM25 score: more than 0"),
  text: z.string().describe("The text of the passage"),
  start: z.number().int().describe("The code unit of the start of the passage in the source text"),
  end: z.number().int().describe("The code unit after the end of the passage in the source text"),
});

export type TextSearchHit = z.infer<typeof TextSearchHitSchema>;

export const TextSearchOutputSchema = z.object({
  hits: z.array(TextSearchHitSchema).describe("The best passages, best first. A passage with no word of the query is not a hit."),
  context: z.string().describe("The hits as numbered text for a prompt: [n] source, then the passage. Empty when there is no hit."),
  passages: z.number().int().describe("The count of the passages that the search ranked"),
});

export type TextSearchOutput = z.infer<typeof TextSearchOutputSchema>;

// =============================================================================
// text.load: read the text files of a folder as sources
// =============================================================================

export const TextLoadInputSchema = z.object({
  folder: z.string().min(1).describe("The folder to read"),
  include: z.array(z.string().min(1)).min(1).default(["**/*.md", "**/*.txt"]).describe("The glob patterns of the files, from the folder"),
  ignore: z.array(z.string().min(1)).default([]).describe("The glob patterns of the files to leave out"),
  maxFiles: z.number().int().min(1).max(10_000).default(1_000).describe("The most files. More files is an error."),
  maxBytes: z.number().int().min(1).max(100_000_000).default(20_000_000).describe("The most bytes of all the files. More bytes is an error."),
});

export type TextLoadInput = z.input<typeof TextLoadInputSchema>;

export const TextLoadOutputSchema = z.object({
  sources: z.array(TextSourceSchema).describe("One source for each file, in the order of the paths. The id is the path from the folder, with /."),
  bytes: z.number().int().describe("The count of the bytes of all the files"),
});

export type TextLoadOutput = z.infer<typeof TextLoadOutputSchema>;
