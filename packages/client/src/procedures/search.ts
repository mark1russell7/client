/**
 * The search of a catalog of procedures or tools (direction 40, the tool surface). A server with
 * thousands of procedures cannot give each tool to the context of a session. The session searches
 * the catalog, reads the description of a hit, and calls it. This file holds the one ranking:
 * `procedure.search` and the search listing of the MCP server use it.
 *
 * The ranking is BM25 over three fields: the words of the name (weight 3), the tags (weight 2)
 * and the description (weight 1). A word of the query also matches the start of a longer word of
 * a document, at half weight, so `boot` finds `bootstrap`. A synonym of a word of the query from
 * the thesaurus also matches at half weight, so `remove` finds `delete`.
 *
 * The BM25 index and the BM25 score come from `@mark1russell7/text/bm25`, the home of BM25. This
 * file gives only the fields, the start of a word and the thesaurus of a catalog of tools.
 *
 * Each search gives one span and one point of a duration histogram (`SEARCH_TELEMETRY`). The
 * count of the points gives the rate, and the points with `error.type` give the errors. With no
 * OpenTelemetry SDK, the API does nothing.
 */

import { context, metrics, SpanKind } from "@opentelemetry/api";
import type { Histogram, MeterProvider } from "@opentelemetry/api";
import { bm25Index, bm25Rank, type Bm25Index } from "@mark1russell7/text/bm25";
import { endApiSpan, errorTypeOf, SPAN_ATTRIBUTES, startApiSpan, TRACER_NAME } from "../tracing/otel.js";

/** One document of a search: the text of one procedure or one tool. */
export interface SearchDocument {
  /** The name that a hit gives: the key of a procedure, or the name of a tool. */
  readonly name: string;
  /** The text of the name field, for example the segments of a path. The default is the name. */
  readonly words?: readonly string[] | undefined;
  readonly description?: string | undefined;
  readonly tags?: readonly string[] | undefined;
}

/** One hit of a search. */
export interface SearchHit {
  readonly name: string;
  /** The first line of the description, at most 200 characters. */
  readonly description: string | undefined;
  /** The score of the match, rounded to 3 decimals. A better match has a higher score. */
  readonly score: number;
}

/** The options of a search. */
export interface SearchOptions {
  /** The most hits to give, from 1 to 100. The default is 10. */
  readonly limit?: number | undefined;
}

/** The result of a search. */
export interface SearchResult {
  /** The best hits, the best first. Two hits with one score are in the order of their names. */
  readonly hits: SearchHit[];
  /** The number of documents that match one word of the query or more. */
  readonly matched: number;
  /** The number of documents of the search. */
  readonly total: number;
}

/** The default number of hits of a search. */
export const SEARCH_LIMIT = 10;

/** The most hits of one search. */
export const SEARCH_MAX_LIMIT = 100;

/** The longest description of a hit, in characters. */
const HIT_DESCRIPTION_LENGTH = 200;

// The words that do not tell one procedure from another
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "each", "for", "from", "in", "into", "is", "it",
  "its", "of", "on", "or", "that", "the", "this", "to", "with",
]);

// The weight of each field in the term frequency of a document. The index counts words, so each
// weight is a whole number: a word of the name goes into the index 3 times.
const NAME_WEIGHT = 3;
const TAG_WEIGHT = 2;
const DESCRIPTION_WEIGHT = 1;

// A word of the query that is the start of a longer word: its weight, and its shortest length
const PREFIX_WEIGHT = 0.5;
const PREFIX_LENGTH = 3;

// The parameters of BM25
const K1 = 1.2;
const B = 0.75;

// The one term of the index of one word of a query, with its start matches (`postingsOf`)
const QUERY_TERM = "query";

// A synonym of a word of the query matches at this weight, so the word itself counts more
const SYNONYM_WEIGHT = 0.5;

/**
 * The thesaurus of the search: groups of the general words of tool operations and their objects.
 * Each word of a group is a synonym of each other word of the group. An entry with a space is a
 * phrase: two adjacent words of the query that match the single words of their group. A word can
 * be in more than one group. The groups name operations, not single tools, so a new tool needs no
 * new entry.
 */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  // The operations on things
  ["create", "make", "new", "generate", "scaffold"],
  ["add", "insert", "append"],
  ["delete", "remove", "erase", "drop", "rm", "unlink", "destroy"],
  ["update", "modify", "change", "edit", "alter"],
  ["get", "read", "retrieve", "fetch", "load"],
  ["pull", "download", "fetch"],
  ["push", "upload"],
  ["write", "save", "store", "persist"],
  ["list", "enumerate", "ls"],
  ["find", "search", "locate", "lookup", "query"],
  ["copy", "duplicate", "clone"],
  ["move", "rename", "mv"],
  ["diff", "difference", "compare", "delta"],
  ["merge", "combine", "join", "union"],
  ["split", "divide", "partition"],
  ["sort", "order"],
  ["reduce", "fold", "accumulate"],
  ["validate", "check", "verify", "lint"],
  ["parse", "decode", "deserialize"],
  ["stringify", "serialize", "encode"],
  ["format", "prettify"],
  // The operations on runs
  ["run", "execute", "exec", "invoke", "launch"],
  ["stop", "kill", "terminate", "halt", "abort"],
  ["restart", "reboot", "reload"],
  ["wait", "sleep", "delay", "pause"],
  ["parallel", "concurrent", "concurrently", "simultaneous", "simultaneously", "same time"],
  ["chain", "sequence", "sequential", "serial", "series"],
  // The objects
  ["directory", "folder", "dir"],
  ["repository", "repo"],
  ["package", "library", "lib"],
  ["configuration", "config", "setting"],
  ["environment", "env"],
  ["record", "document", "row"],
  ["statistic", "stat", "metric"],
  ["error", "failure", "fault", "exception"],
];

// A part of a text: a run of capitals before a capital and a lower-case letter, a word with one
// capital or none, or a run of digits. `HTTPServer` gives `HTTP` and `Server`.
const WORD_PART = /\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\p{N}+/gu;

/**
 * This function gives the search words of a text, in lower case. It splits the text at each
 * character that is not a letter or a digit, and at each change of case in a word, so
 * `bootstrapMedian` gives `bootstrap` and `median`. It removes the stop words and the plural `s`.
 *
 * The split of a word at a change of case is a part of case conversion. It moves to
 * `@mark1russell7/text` when that package has its case functions.
 */
export function searchWords(text: string): string[] {
  const words: string[] = [];
  for (const part of text.split(/[^\p{L}\p{N}]+/u)) {
    for (const match of part.matchAll(WORD_PART)) {
      const word = match[0].toLowerCase();
      if (STOP_WORDS.has(word)) continue;
      words.push(word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
    }
  }
  return words;
}

/** The synonyms of each word and of each phrase of the thesaurus, in the form of `searchWords`. */
interface Thesaurus {
  readonly words: ReadonlyMap<string, ReadonlySet<string>>;
  readonly phrases: ReadonlyMap<string, ReadonlySet<string>>;
}

function thesaurusOf(groups: readonly (readonly string[])[]): Thesaurus {
  const words = new Map<string, Set<string>>();
  const phrases = new Map<string, Set<string>>();
  for (const group of groups) {
    const singles: string[] = [];
    const multiples: string[] = [];
    for (const entry of group) {
      const parts = searchWords(entry);
      if (parts.length === 1) singles.push(parts[0]!);
      else if (parts.length > 1) multiples.push(parts.join(" "));
    }
    for (const word of singles) {
      const synonyms = words.get(word) ?? new Set<string>();
      for (const other of singles) if (other !== word) synonyms.add(other);
      words.set(word, synonyms);
    }
    for (const phrase of multiples) {
      const synonyms = phrases.get(phrase) ?? new Set<string>();
      for (const word of singles) synonyms.add(word);
      phrases.set(phrase, synonyms);
    }
  }
  return { words, phrases };
}

const THESAURUS = thesaurusOf(SYNONYM_GROUPS);

/** One term of a query: the words that match it, each with its weight. */
type Term = ReadonlyMap<string, number>;

/**
 * This function gives the terms of a query. Each word of the query is a term with the word at
 * weight 1 and its synonyms at `SYNONYM_WEIGHT`. Two adjacent words that are a phrase of the
 * thesaurus also give a term of the synonyms of the phrase.
 */
function termsOf(words: readonly string[]): Term[] {
  const terms: Term[] = [];
  const termOf = (exact: string | undefined, synonyms: Iterable<string>): Term => {
    const term = new Map<string, number>();
    for (const synonym of synonyms) term.set(synonym, SYNONYM_WEIGHT);
    if (exact !== undefined) term.set(exact, 1);
    return term;
  };
  for (const word of new Set(words)) terms.push(termOf(word, THESAURUS.words.get(word) ?? []));
  for (let i = 0; i + 1 < words.length; i++) {
    const synonyms = THESAURUS.phrases.get(`${words[i]} ${words[i + 1]}`);
    if (synonyms !== undefined) terms.push(termOf(undefined, synonyms));
  }
  return terms;
}

/** The first line of a description, at most `HIT_DESCRIPTION_LENGTH` characters. */
function hitDescription(description: string | undefined): string | undefined {
  if (description === undefined) return undefined;
  const line = description.trim().split("\n", 1)[0]!.trim();
  return line.length <= HIT_DESCRIPTION_LENGTH ? line : `${line.slice(0, HIT_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

/**
 * This function gives the words of a document for the BM25 index. It gives each search word of a
 * field as many times as the weight of the field. Thus the count of a word in the index is its
 * weighted frequency, and the length of the document is its weighted length.
 */
function fieldWords(document: SearchDocument): string[] {
  const words: string[] = [];
  const add = (texts: readonly string[], weight: number): void => {
    for (const text of texts) {
      for (const word of searchWords(text)) {
        for (let time = 0; time < weight; time++) words.push(word);
      }
    }
  };
  add(document.words ?? [document.name], NAME_WEIGHT);
  add(document.tags ?? [], TAG_WEIGHT);
  add(document.description === undefined ? [] : [document.description], DESCRIPTION_WEIGHT);
  return words;
}

/**
 * This function gives the count of one word of a query in each document of the index that has
 * it. A longer word of a document that starts with the query word counts at `PREFIX_WEIGHT`, from
 * `PREFIX_LENGTH` characters. The result is the list of the postings of one term of the index.
 */
function postingsOf(index: Bm25Index, query: string): [document: number, count: number][] {
  const counts = new Map<number, number>();
  for (const [word, postings] of Object.entries(index.postings)) {
    const weight = word === query ? 1 : query.length >= PREFIX_LENGTH && word.startsWith(query) ? PREFIX_WEIGHT : 0;
    if (weight === 0) continue;
    for (const [document, count] of postings) counts.set(document, (counts.get(document) ?? 0) + count * weight);
  }
  return [...counts];
}

/** This function gives the result of a search for the search words of a query. */
function rank(documents: readonly SearchDocument[], words: readonly string[], options: SearchOptions): SearchResult {
  const asked = options.limit !== undefined && Number.isFinite(options.limit) ? Math.trunc(options.limit) : SEARCH_LIMIT;
  const limit = Math.min(SEARCH_MAX_LIMIT, Math.max(1, asked));
  const total = documents.length;
  if (words.length === 0 || total === 0) return { hits: [], matched: 0, total };

  const index = bm25Index(documents.map(fieldWords), { k1: K1, b: B });
  const scores = new Array<number>(total).fill(0);
  // Each word of a term has its own IDF, so a common synonym does not lower the weight of a rare
  // word. A document scores the best word of each term, so two synonyms do not count two times.
  for (const term of termsOf(words)) {
    const best = new Array<number>(total).fill(0);
    for (const [word, weight] of term) {
      const postings = postingsOf(index, word);
      if (postings.length === 0) continue;
      // The BM25 score of the home, for an index with one term: the word and its start matches
      for (const { index: i, score } of bm25Rank({ ...index, postings: { [QUERY_TERM]: postings } }, [QUERY_TERM])) {
        best[i] = Math.max(best[i]!, weight * score);
      }
    }
    best.forEach((score, i) => {
      scores[i]! += score;
    });
  }

  const matches = documents
    .map((document, i) => ({ document, score: scores[i]! }))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || (a.document.name < b.document.name ? -1 : a.document.name > b.document.name ? 1 : 0));
  const hits = matches.slice(0, limit).map(({ document, score }) => ({
    name: document.name,
    description: hitDescription(document.description),
    score: Math.round(score * 1000) / 1000,
  }));
  return { hits, matched: matches.length, total };
}

/**
 * The names of the telemetry of a search. Each search gives one span and one point of the
 * duration histogram. The count of the points gives the rate of the searches, and the points
 * with the attribute `error.type` give the errors.
 */
export const SEARCH_TELEMETRY = {
  /** The name of the span of each search: an internal span */
  span: "catalog.search",
  /** The histogram of the duration of each search, in seconds */
  duration: "catalog.search.duration",
  /** The span attribute of the number of documents of the search */
  documents: "catalog.search.documents",
  /** The span attribute of the number of search words of the query */
  words: "catalog.search.query.words",
  /** The span attribute of the number of documents that match */
  matched: "catalog.search.matched",
  /** The span attribute of the number of hits that the search gives */
  hits: "catalog.search.hits",
} as const;

/** The bucket boundaries of the duration histogram, in seconds: from 0.1 ms to 1 s */
const SEARCH_DURATION_BOUNDARIES: readonly number[] = [1e-4, 2.5e-4, 5e-4, 1e-3, 2.5e-3, 5e-3, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1];

/** The duration histogram of one meter provider */
interface DurationHistogram {
  readonly provider: MeterProvider;
  readonly histogram: Histogram;
}

let durations: DurationHistogram | undefined;

/**
 * This function gives the duration histogram of the global meter provider. A program can register
 * its provider after the first search, so the histogram changes when the provider changes.
 */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  const cached = durations;
  if (cached !== undefined && cached.provider === provider) return cached.histogram;
  const histogram = provider.getMeter(TRACER_NAME).createHistogram(SEARCH_TELEMETRY.duration, {
    unit: "s",
    description: "The duration of each search of a catalog of procedures or tools",
    advice: { explicitBucketBoundaries: [...SEARCH_DURATION_BOUNDARIES] },
  });
  durations = { provider, histogram };
  return histogram;
}

/** This function records the duration of one search, with the error type of a search that failed. */
function recordDuration(started: number, errorType?: string): void {
  const seconds = Math.max(0, performance.now() - started) / 1000;
  durationHistogram().record(seconds, errorType === undefined ? {} : { [SPAN_ATTRIBUTES.errorType]: errorType });
}

/**
 * This function gives the documents that match a query, the best match first. A query with no
 * search words (for example only stop words) matches nothing. The ranking is BM25. A rare word
 * counts more than a common word. A short document with the word counts more than a long one.
 *
 * Each search gives the span `catalog.search` and a point of `catalog.search.duration`
 * (`SEARCH_TELEMETRY`). A search that fails gives the span the status of an error and the point
 * the attribute `error.type`.
 */
export function searchDocuments(documents: readonly SearchDocument[], query: string, options: SearchOptions = {}): SearchResult {
  const started = performance.now();
  const span = startApiSpan(SEARCH_TELEMETRY.span, SpanKind.INTERNAL, context.active(), { [SEARCH_TELEMETRY.documents]: documents.length });
  let result: SearchResult;
  try {
    const words = searchWords(query);
    span?.setAttribute(SEARCH_TELEMETRY.words, words.length);
    result = rank(documents, words, options);
  } catch (error) {
    if (span !== undefined) endApiSpan(span, error);
    recordDuration(started, errorTypeOf(error));
    throw error;
  }
  if (span !== undefined) {
    span.setAttribute(SEARCH_TELEMETRY.matched, result.matched);
    span.setAttribute(SEARCH_TELEMETRY.hits, result.hits.length);
    endApiSpan(span);
  }
  recordDuration(started);
  return result;
}
