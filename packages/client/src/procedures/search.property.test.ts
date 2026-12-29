/**
 * The properties of the search of a catalog of tools, with seeds from
 * rigor-generators. Each score is the BM25 score of the home (`@mark1russell7/text/bm25`) over the
 * weighted fields. The weighted fields are the name 3 times, the tags 2 times and the description
 * 1 time.
 *
 * The words of `VOCABULARY` are not stop words, plurals or synonyms, and no word is the start of
 * another word. The words of `FRAGMENTS` and `RELATED` have synonyms, a phrase and starts of words.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { bm25Index, bm25Rank, bm25RankTerms, type Bm25Term } from "@mark1russell7/text/bm25";
import { searchDocuments, type SearchDocument } from "./search.js";

const SEED = seedOf("tool-search");
const RUNS = 200;

/** The words of the catalogs and the queries */
const VOCABULARY = ["alpha", "bravo", "kilo", "lima", "mike", "oscar", "papa", "quebec", "romeo", "tango", "victor", "zulu"] as const;

/** One document as the words of its three fields */
interface Fields {
  readonly name: readonly string[];
  readonly tags: readonly string[];
  readonly description: readonly string[];
}

const word = fc.constantFrom(...VOCABULARY);

const fieldsArbitrary: fc.Arbitrary<Fields> = fc.record({
  name: fc.array(word, { minLength: 1, maxLength: 3 }),
  tags: fc.array(word, { maxLength: 2 }),
  description: fc.array(word, { maxLength: 8 }),
});

const catalogArbitrary = fc.array(fieldsArbitrary, { maxLength: 25 });
const queryArbitrary = fc.array(word, { minLength: 1, maxLength: 3 });

/** The search document of the fields of a catalog entry. Each name is unique. */
const documentOf = (fields: Fields, at: number): SearchDocument => ({
  name: `tool.t${String(at).padStart(2, "0")}`,
  words: fields.name,
  tags: fields.tags,
  description: fields.description.join(" "),
});

/** This function gives the term of a word of a query: the word at weight 1 and its synonyms at 0.5. */
const termOf = (exact: string | undefined, ...synonyms: string[]): Bm25Term => [
  ...(exact === undefined ? [] : [{ word: exact }]),
  ...synonyms.map((synonym) => ({ word: synonym, weight: 0.5 })),
];

/**
 * The parts of a query with their terms: the terms of the words, and then the term of the phrase.
 * A synonym that no document has adds nothing, so this table does not have `simultaneous`.
 */
const FRAGMENTS = {
  remove: { words: [termOf("remove", "delete", "erase", "drop", "rm", "unlink", "destroy")], phrase: [] },
  copy: { words: [termOf("copy", "duplicate", "clone")], phrase: [] },
  sort: { words: [termOf("sort", "order")], phrase: [] },
  boot: { words: [termOf("boot")], phrase: [] },
  bo: { words: [termOf("bo")], phrase: [] },
  "same time": { words: [termOf("same"), termOf("time")], phrase: [termOf(undefined, "parallel", "concurrent", "concurrently")] },
} as const satisfies Record<string, { readonly words: readonly Bm25Term[]; readonly phrase: readonly Bm25Term[] }>;

/** The words of the documents: words of the queries, their synonyms, and longer words that start with one of them */
const RELATED = [
  "remove", "remover", "delete", "deleted", "drop", "dropdown", "rm", "rmdir", "copy", "copying", "clone", "sort", "sorted", "order", "ordered",
  "boot", "bootstrap", "same", "time", "timer", "parallel", "concurrent", "concurrently", "alpha", "bravo",
] as const;

const related = fc.constantFrom(...RELATED);

const relatedArbitrary: fc.Arbitrary<Fields> = fc.record({
  name: fc.array(related, { minLength: 1, maxLength: 3 }),
  tags: fc.array(related, { maxLength: 2 }),
  description: fc.array(related, { maxLength: 8 }),
});

const fragmentsArbitrary = fc.uniqueArray(fc.constantFrom(...(Object.keys(FRAGMENTS) as (keyof typeof FRAGMENTS)[])), { minLength: 1, maxLength: 3 });

const repeat = (words: readonly string[], times: number): string[] => words.flatMap((one) => Array.from({ length: times }, () => one));

describe("the search of a catalog, as properties", () => {
  it("gives each score as the BM25 score of the home over the weighted fields", () => {
    fc.assert(
      fc.property(catalogArbitrary, queryArbitrary, (catalog, query) => {
        const index = bm25Index(catalog.map((fields) => [...repeat(fields.name, 3), ...repeat(fields.tags, 2), ...fields.description]));
        const expected = new Map(bm25Rank(index, query).map((score) => [documentOf(catalog[score.index]!, score.index).name, Math.round(score.score * 1000) / 1000]));
        const result = searchDocuments(catalog.map(documentOf), query.join(" "), { limit: 100 });
        for (const hit of result.hits) expect(hit.score).toBe(expected.get(hit.name));
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it("gives each score as the score of the home, with synonyms, a phrase and starts of words", () => {
    fc.assert(
      fc.property(fc.array(relatedArbitrary, { maxLength: 25 }), fragmentsArbitrary, (catalog, fragments) => {
        const index = bm25Index(catalog.map((fields) => [...repeat(fields.name, 3), ...repeat(fields.tags, 2), ...fields.description]));
        const terms = [...fragments.flatMap((one) => FRAGMENTS[one].words), ...fragments.flatMap((one) => FRAGMENTS[one].phrase)];
        const expected = bm25RankTerms(index, terms, { prefix: { weight: 0.5, min: 3 } })
          .filter(({ score }) => score > 0)
          .map(({ index: at, score }) => ({ name: documentOf(catalog[at]!, at).name, score: Math.round(score * 1000) / 1000 }));
        const { hits } = searchDocuments(catalog.map(documentOf), fragments.join(" "), { limit: 100 });
        const byName = (a: { name: string }, b: { name: string }): number => (a.name < b.name ? -1 : 1);
        expect(hits.map(({ name, score }) => ({ name, score })).sort(byName)).toEqual(expected.sort(byName));
      }),
      { seed: seedOf("tool-search/terms"), numRuns: 500 },
    );
  });

  it("gives each document that has a word of the query, and no other document", () => {
    fc.assert(
      fc.property(catalogArbitrary, queryArbitrary, (catalog, query) => {
        const wanted = catalog
          .map(documentOf)
          .filter((_, at) => {
            const fields = catalog[at]!;
            return query.some((one) => fields.name.includes(one) || fields.tags.includes(one) || fields.description.includes(one));
          })
          .map((document) => document.name);
        const result = searchDocuments(catalog.map(documentOf), query.join(" "), { limit: 100 });
        expect(result.hits.map((hit) => hit.name).sort()).toEqual(wanted.sort());
        expect(result.matched).toBe(wanted.length);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it("gives the best hits first, at most the limit, and counts each match", () => {
    fc.assert(
      fc.property(catalogArbitrary, queryArbitrary, fc.integer({ min: 1, max: 30 }), (catalog, query, limit) => {
        const result = searchDocuments(catalog.map(documentOf), query.join(" "), { limit });
        expect(result.total).toBe(catalog.length);
        expect(result.matched).toBeLessThanOrEqual(result.total);
        expect(result.hits).toHaveLength(Math.min(limit, result.matched));
        for (const hit of result.hits) expect(hit.score).toBeGreaterThan(0);
        for (let at = 1; at < result.hits.length; at++) expect(result.hits[at - 1]!.score).toBeGreaterThanOrEqual(result.hits[at]!.score);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it("gives the same result for each order of the catalog", () => {
    fc.assert(
      fc.property(catalogArbitrary, queryArbitrary, fc.nat(), (catalog, query, turn) => {
        const documents = catalog.map(documentOf);
        const shift = documents.length === 0 ? 0 : turn % documents.length;
        const reordered = [...documents.slice(shift), ...documents.slice(0, shift)].reverse();
        expect(searchDocuments(reordered, query.join(" "), { limit: 100 })).toEqual(searchDocuments(documents, query.join(" "), { limit: 100 }));
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });
});
