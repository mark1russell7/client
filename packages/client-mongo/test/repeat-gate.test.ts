import { describe, expect, it } from "vitest";
import { loadFiles, repeatsOf } from "./repeat-gate.js";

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
});
