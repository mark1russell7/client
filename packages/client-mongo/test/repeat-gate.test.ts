import { describe, expect, it } from "vitest";
import { collectionStorageContract } from "@procedures/collections/testing";
import { countFailures, failureTable, loadFiles, namePattern, repeatsOf, TIMED_OUT_CASES } from "./repeat-gate.js";

describe("the repeat gate of the storage contract", () => {
  it("reads the count of repeats, and refuses a value that is not a whole number from 1", () => {
    expect(repeatsOf("20")).toBe(20);
    expect(repeatsOf("1")).toBe(1);
    for (const bad of [undefined, "", "0", "-3", "2.5", "many"]) expect(repeatsOf(bad)).toBeUndefined();
  });

  it("loads each storage test file with no failpoint, and not the two files of the case", () => {
    const load = loadFiles("src/storage");
    expect(load.length).toBeGreaterThan(0);
    expect(load).not.toContain("src/storage/document-storage.test.ts");
    expect(load).not.toContain("src/storage/partition-sequence.test.ts");
    expect(load.every((file) => file.startsWith("src/storage/") && file.endsWith(".test.ts"))).toBe(true);
  });

  it("selects each name as plain text", () => {
    const pattern = new RegExp(namePattern(TIMED_OUT_CASES));
    expect(pattern.test("MongoDocumentStorage with a partition setBatch() and getBatch(): the last value of an id wins")).toBe(true);
    expect(pattern.test("MongoDocumentStorage clear() deletes every item, and the storage takes new items after it")).toBe(true);
    expect(pattern.test("MongoDocumentStorage has() and size()")).toBe(false);
  });

  it("names cases of the contract", () => {
    const names = collectionStorageContract({ create: () => Promise.reject(new Error("no case starts here")) }).map((entry) => entry.name);
    for (const name of TIMED_OUT_CASES) expect(names.filter((entry) => entry.startsWith(name))).toHaveLength(1);
  });

  it("counts the runs and the failures of each case, and the repeats with no case", () => {
    const file = "a.test.ts";
    const result = countFailures([[{ file, name: "a", ms: 10 }, { file, name: "b", ms: 40 }], [{ file, name: "a", ms: 5001, failed: true }, { file, name: "b", ms: 30 }], []]);
    expect(result).toEqual({
      cases: [
        { name: "a", runs: 2, failures: 1, slowestMs: 5001 },
        { name: "b", runs: 2, failures: 0, slowestMs: 40 },
      ],
      failures: 1,
      empty: [3],
    });
    expect(failureTable(result.cases)).toContain("| 1 | 2 | 5001 | a |");
  });
});
