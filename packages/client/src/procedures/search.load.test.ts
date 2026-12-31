/**
 * The load of the search does no work of a search. Each host loads this module at its start, and
 * many hosts never search. The gate counts the calls, so it does not depend on the speed of the
 * machine: the index and the rank of the home, and the split of a text into words.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ home: [] as string[] }));

vi.mock("@mark1russell7/text/bm25", async (original) => {
  const home = await original<typeof import("@mark1russell7/text/bm25")>();
  const counted = <A extends unknown[], R>(name: string, run: (...args: A) => R) => (...args: A): R => {
    calls.home.push(name);
    return run(...args);
  };
  return { ...home, bm25Index: counted("bm25Index", home.bm25Index), bm25RankTerms: counted("bm25RankTerms", home.bm25RankTerms) };
});

afterEach(() => vi.restoreAllMocks());

describe("the load of the search", () => {
  it("builds no thesaurus and no index, and the first search builds them one time", async () => {
    const split = vi.spyOn(String.prototype, "matchAll");
    const { searchDocuments } = await import("./search.js");
    expect(split.mock.calls.length, "the load split a text into words").toBe(0);
    expect(calls.home).toEqual([]);

    const search = (): number => {
      split.mockClear();
      expect(searchDocuments([{ name: "x.delete" }], "remove").hits.map((hit) => hit.name)).toEqual(["x.delete"]);
      return split.mock.calls.length;
    };
    const first = search();
    const second = search();
    expect(first, "the first search builds the thesaurus").toBeGreaterThan(second);
    expect(search()).toBe(second);
    expect(calls.home).toEqual(["bm25Index", "bm25RankTerms", "bm25Index", "bm25RankTerms", "bm25Index", "bm25RankTerms"]);
  });
});
