/**
 * The batched reads of the states of pull requests, files and commits: the query builders and the readers of the answers.
 */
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
  readFileStates,
  readPullStates,
  STATES_BATCH,
} from "./states.js";

describe("isRepoRef", () => {
  it("accepts owner/name and refuses each other text", () => {
    expect(["octo/hello", "o-1/n.m_2"].map(isRepoRef)).toEqual([true, true]);
    for (const text of ["octo", "octo/", "/hello", "octo/hello/x", "octo/he llo", "", "../hello", "octo/..", "octo/.", "octo/a?b", "octo/a%2f", "octo/a\n", 'o"x/n']) expect(isRepoRef(text), text).toBe(false);
    expect(isRepoRef("octo/.github")).toBe(true);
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

  it("refuses an owner with a quote, so a quote cannot change the query", () => {
    expect(() => pullStatesQuery([{ repo: 'o"x/n', number: 3 }])).toThrow(RangeError);
  });

  it("keeps the order of each repository for many items", () => {
    const pulls = Array.from({ length: 2000 }, (_, i) => ({ repo: `o/${i % 2}`, number: i + 1 }));
    expect([...pullStatesQuery(pulls).keys.values()]).toEqual([...pulls.filter((_, i) => i % 2 === 0), ...pulls.filter((_, i) => i % 2 === 1)].map(pullKey));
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
      errors: [{ type: "NOT_FOUND" }],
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
    for (const item of [{ state: "DRAFT" }, {}, "text", 1]) expect(pullStatesOf({ data: { r0: { p0: item } } }, one.keys).get("o/a#1")).toBeNull();
  });

  it("gives null for an item that failed for a reason other than NOT_FOUND", () => {
    const answer = {
      data: { r0: { p0: null, p1: { state: "OPEN" }, p2: null, p3: null }, r1: null },
      errors: [{ type: "SERVICE_UNAVAILABLE", path: ["r0", "p0"] }, { type: "NOT_FOUND", path: ["r0", "p2"] }, { message: "no type", path: ["r0", "p3", "state"] }, { type: "FORBIDDEN", path: ["r1"] }, { type: "NOT_FOUND" }, null],
    };
    expect([...pullStatesOf(answer, keys).values()]).toEqual([null, "open", "missing", null, null]);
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
    const answer = { data: { r0: { f0: { __typename: "Blob" }, f1: { __typename: "Tree" }, f2: null }, r1: null } };
    expect([...fileStatesOf(answer, keys).values()]).toEqual([true, true, false, false]);
    expect([...fileStatesOf(null, keys).values()]).toEqual([null, null, null, null]);
  });
});

describe("readPullStates and readFileStates", () => {
  it("send one query for each batch, and give the state of each item", async () => {
    const sent: string[] = [];
    const pulls = Array.from({ length: STATES_BATCH + 1 }, (_, i) => ({ repo: "o/a", number: i + 1 }));
    const states = await readPullStates(pulls, async (query) => {
      sent.push(query);
      return { data: { r0: { p0: { state: sent.length === 1 ? "OPEN" : "MERGED" } } } };
    });
    expect(sent).toHaveLength(2);
    expect([states.size, states.get("o/a#1"), states.get("o/a#2"), states.get(`o/a#${STATES_BATCH + 1}`)]).toEqual([STATES_BATCH + 1, "open", "missing", "merged"]);
  });

  it("read the files, and give null for a file that GitHub could not read", async () => {
    const files = ["a", "b", "c"].map((path) => ({ repo: "o/a", path }));
    const answer = { data: { r0: { f0: { __typename: "Blob" }, f1: null, f2: null } }, errors: [{ type: "INTERNAL", path: ["r0", "f2"] }] };
    expect([...(await readFileStates(files, async () => answer)).values()]).toEqual([true, false, null]);
    expect((await readFileStates([], async () => Promise.reject(new Error("no query")))).size).toBe(0);
  });

  it("give the error of the send to the caller", async () => {
    await expect(readPullStates([{ repo: "o/a", number: 1 }], async () => Promise.reject(new Error("no answer")))).rejects.toThrow("no answer");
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
    for (const repo of ["oa", "../a", "o/..", "o/a?x=1", "o/a#b", "o/a%2f.."]) expect(() => commitComparePath(repo, "abc123"), repo).toThrow(RangeError);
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
