/** The estimate of the work of a pattern: a pattern that can block the host is costly, and a usual pattern is not. */

import { describe, expect, it } from "vitest";
import { isCostlyPattern } from "./pattern-cost.js";

describe("isCostlyPattern", () => {
  it.each(["^(a+)+$", "^(a|a)*$", "^(\\w*)*x", "(?:a?b?){30}", "^a*a*a*a*b$"])("finds %s costly on a long text", (pattern) => {
    expect(isCostlyPattern(pattern, 200)).toBe(true);
  });

  it.each(["^[a-z][a-z0-9-]*$", "^\\d{4}-\\d{2}-\\d{2}$", "^(https?)://[^/]+/", "^[^@]+@[^@]+$", "^(?:read|write)$", "[+*(]{3}"])("lets %s run on a long text", (pattern) => {
    expect(isCostlyPattern(pattern, 200)).toBe(false);
  });

  it("lets a pattern run on a short text when the count of its ways is small", () => {
    expect(isCostlyPattern("^(a+)+$", 10)).toBe(false);
    expect(isCostlyPattern("^(a+)+$", 40)).toBe(true);
  });
});
