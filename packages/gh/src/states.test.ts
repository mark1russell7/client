/**
 * The batched reads of the states of pull requests, files and commits: the query builders and the readers of the answers.
 */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  isRepoRef,
  commitComparePath,
  commitPlaceOf,
  commitPlaceOfRefusal,
  fileKey,
  fileStatesOf,
  fileStatesQuery,
  inBatches,
  pullKey,
  pullStatesOf,
  pullStatesQuery,
  STATES_BATCH,
} from "./states.js";

describe("isRepoRef", () => {
  it("accepts owner/name and refuses each other text", () => {
    expect(["octo/hello", "o-1/n.m_2"].map(isRepoRef)).toEqual([true, true]);
    expect(["octo", "octo/", "/hello", "octo/hello/x", "octo/he llo", ""].map(isRepoRef)).toEqual([false, false, false, false, false, false]);
  });
});

describe("pullStatesQuery", () => {
  it("gives one alias for each repository and each pull request", () => {
    const { query, keys } = pullStatesQuery([
      { repo: "o/a", number: 1 },
      { repo: "o/b", number: 7 },
      { repo: "o/a", number: 2 },
    ]);
    expect(query).toBe(
      'query { r0: repository(owner: "o", name: "a") { p0: pullRequest(number: 1) { state } p1: pullRequest(number: 2) { state } } r1: repository(owner: "o", name: "b") { p0: pullRequest(number: 7) { state } } }',
    );
    expect([...keys]).toEqual([["r0.p0", "o/a#1"], ["r0.p1", "o/a#2"], ["r1.p0", "o/b#7"]]);
  });

  it("quotes the owner and the name, so a quote cannot change the query", () => {
    const { query } = pullStatesQuery([{ repo: 'o"x/n', number: 3 }]);
    expect(query).toContain('owner: "o\\"x"');
  });

  it("refuses a bad repository or number", () => {
    expect(() => pullStatesQuery([{ repo: "noslash", number: 1 }])).toThrow(RangeError);
    expect(() => pullStatesQuery([{ repo: "o/a/b", number: 1 }])).toThrow(RangeError);
    expect(() => pullStatesQuery([{ repo: "/a", number: 1 }])).toThrow(RangeError);
    expect(() => pullStatesQuery([{ repo: "o/a", number: 0 }])).toThrow(RangeError);
    expect(() => pullStatesQuery([{ repo: "o/a", number: 1.5 }])).toThrow(RangeError);
  });

  it("gives an empty query for no pull request", () => {
    expect(pullStatesQuery([]).keys.size).toBe(0);
  });
});

describe("pullStatesOf", () => {
  const { keys } = pullStatesQuery([
    { repo: "o/a", number: 1 },
    { repo: "o/a", number: 2 },
    { repo: "o/a", number: 3 },
    { repo: "o/a", number: 4 },
    { repo: "o/gone", number: 5 },
  ]);

  it("reads merged, open, closed and missing", () => {
    const answer = {
      data: { r0: { p0: { state: "MERGED" }, p1: { state: "OPEN" }, p2: { state: "CLOSED" }, p3: null }, r1: null },
      errors: [{ type: "NOT_FOUND", path: ["r0", "p3"] }, { type: "NOT_FOUND", path: ["r1"] }],
    };
    expect(Object.fromEntries(pullStatesOf(answer, keys))).toEqual({
      "o/a#1": "merged",
      "o/a#2": "open",
      "o/a#3": "closed",
      "o/a#4": "missing",
      "o/gone#5": "missing",
    });
  });

  it("gives null for each pull request when the answer has no data", () => {
    for (const answer of [null, undefined, "text", {}, { data: null }, { errors: [] }]) {
      expect([...pullStatesOf(answer, keys).values()].every((v) => v === null)).toBe(true);
    }
  });

  it("gives null for a state that it does not know", () => {
    const one = pullStatesQuery([{ repo: "o/a", number: 1 }]);
    expect(pullStatesOf({ data: { r0: { p0: { state: "DRAFT" } } } }, one.keys).get("o/a#1")).toBeNull();
  });

  it("gives null for an alias that GitHub refused to read: only NOT_FOUND is missing", () => {
    const answer = {
      data: { r0: { p0: { state: "MERGED" }, p1: null, p2: null, p3: null }, r1: null },
      errors: [{ type: "FORBIDDEN", path: ["r0", "p1"] }, { path: ["r0", "p2"], message: "Something went wrong" }, { type: "NOT_FOUND", path: ["r0", "p3"] }, { type: "FORBIDDEN", path: ["r1"] }],
    };
    expect([...pullStatesOf(answer, keys).values()]).toEqual(["merged", null, null, "missing", null]);
    // With no error at all, the answer does not tell why the alias has no value.
    expect([...pullStatesOf({ data: { r0: null, r1: null } }, keys).values()]).toEqual([null, null, null, null, null]);
  });

  it("gives no missing for any other error, with and without a path", () => {
    const one = pullStatesQuery([{ repo: "o/a", number: 1 }]);
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), fc.constantFrom(undefined, ["r0"], ["r0", "p0"], ["r0", "p0", "state"]), fc.boolean(), (type, path, whole) => {
        const answer = { data: { r0: whole ? null : { p0: null } }, errors: [{ type, path }] };
        expect(pullStatesOf(answer, one.keys).get("o/a#1")).toBe(type === "NOT_FOUND" ? "missing" : null);
      }),
      { seed: seedOf("gh: refused aliases"), numRuns: 200 },
    );
  });
});

describe("fileStatesQuery and fileStatesOf", () => {
  it("asks for each path on the default branch", () => {
    const { query, keys } = fileStatesQuery([{ repo: "o/a", path: "docs/x.md" }, { repo: "o/a", path: 'q"y' }]);
    expect(query).toBe('query { r0: repository(owner: "o", name: "a") { f0: object(expression: "HEAD:docs/x.md") { __typename } f1: object(expression: "HEAD:q\\"y") { __typename } } }');
    expect([...keys.values()]).toEqual(["o/a:docs/x.md", 'o/a:q"y']);
  });

  it("reads a file or folder as true, a missing path or repository as false, and no data as null", () => {
    const { keys } = fileStatesQuery([{ repo: "o/a", path: "f" }, { repo: "o/a", path: "d" }, { repo: "o/a", path: "none" }, { repo: "o/gone", path: "f" }]);
    const answer = { data: { r0: { f0: { __typename: "Blob" }, f1: { __typename: "Tree" }, f2: null }, r1: null }, errors: [{ type: "NOT_FOUND", path: ["r1"] }] };
    expect([...fileStatesOf(answer, keys).values()]).toEqual([true, true, false, false]);
    expect([...fileStatesOf(null, keys).values()]).toEqual([null, null, null, null]);
    const refused = { data: { r0: { f0: { __typename: "Blob" }, f1: null, f2: null }, r1: null }, errors: [{ type: "FORBIDDEN", path: ["r0", "f1"] }, { type: "FORBIDDEN", path: ["r1"] }] };
    expect([...fileStatesOf(refused, keys).values()]).toEqual([true, null, false, null]);
  });
});

describe("the keys and the batches", () => {
  it("gives the keys of a pull request and a file", () => {
    expect(pullKey({ repo: "o/a", number: 9 })).toBe("o/a#9");
    expect(fileKey({ repo: "o/a", path: "x/y" })).toBe("o/a:x/y");
  });

  it("splits a list into batches of STATES_BATCH", () => {
    const list = Array.from({ length: STATES_BATCH * 2 + 1 }, (_, i) => i);
    expect(inBatches(list).map((b) => b.length)).toEqual([STATES_BATCH, STATES_BATCH, 1]);
    expect(inBatches([], 3)).toEqual([]);
    expect(inBatches([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(() => inBatches([1], 0)).toThrow(RangeError);
    expect(() => inBatches([1], 1.5)).toThrow(RangeError);
  });
});

describe("the place of a commit", () => {
  it("gives the compare path and refuses a bad commit or repository", () => {
    expect(commitComparePath("o/a", "abc123")).toBe("repos/o/a/compare/abc123...HEAD");
    expect(() => commitComparePath("o/a", "main")).toThrow(RangeError);
    expect(() => commitComparePath("o/a", "abc")).toThrow(RangeError);
    expect(() => commitComparePath("o/a", "a".repeat(41))).toThrow(RangeError);
    expect(() => commitComparePath("oa", "abc123")).toThrow(RangeError);
  });

  it("reads the status of the compare", () => {
    expect(commitPlaceOf("ahead")).toBe("on-main");
    expect(commitPlaceOf("identical")).toBe("on-main");
    expect(commitPlaceOf("behind")).toBe("off-main");
    expect(commitPlaceOf("diverged")).toBe("off-main");
    expect(commitPlaceOf("other")).toBeNull();
    expect(commitPlaceOf(undefined)).toBeNull();
  });

  it("reads a refused compare: 404 and 422 are missing, each other status is no read", () => {
    expect(commitPlaceOfRefusal(404)).toBe("missing");
    expect(commitPlaceOfRefusal(422)).toBe("missing");
    expect(commitPlaceOfRefusal(500)).toBeNull();
    expect(commitPlaceOfRefusal(403)).toBeNull();
  });
});
