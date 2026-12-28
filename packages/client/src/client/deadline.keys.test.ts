/**
 * The names of the two metadata keys of a deadline. Clients and servers of different versions talk to each other, so a
 * new name breaks a call between them.
 */

import { describe, it, expect, vi } from "vitest";

describe("the metadata keys of a deadline", () => {
  it("keeps its names on the wire", async () => {
    // A fresh import reads the constants in the test, not before it
    vi.resetModules();
    const keys = await import("./deadline.js");
    expect({ timeout: keys.TIMEOUT_METADATA_KEY, deadline: keys.DEADLINE_METADATA_KEY }).toEqual({
      timeout: "procedure-timeout",
      deadline: "__deadline",
    });
  });
});
