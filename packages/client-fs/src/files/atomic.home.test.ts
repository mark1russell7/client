/**
 * The atomic write has one home, the entry `./atomic` of `@mark1russell7/files`. Its tests are there, with the faults.
 * This test fails when this package gets a copy of its own again.
 */
import { describe, expect, it } from "vitest";
import * as home from "@mark1russell7/files/atomic";
import * as files from "./index.js";

describe("the atomic write of ./files", () => {
  it("is the function of the home, and not a copy", () => {
    expect(files.writeFileAtomic).toBe(home.writeFileAtomic);
    expect(files.writeFileAtomicSync).toBe(home.writeFileAtomicSync);
  });
});
