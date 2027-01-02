/** The count of the steps of a pattern: a pattern that can block the host is over the limit, and a usual pattern is not. */

import { describe, expect, it } from "vitest";
import { MAX_PATTERN_STEPS, patternSteps } from "./pattern-cost.js";

const tooLong = (pattern: string, text: string): boolean => patternSteps(pattern, text) > MAX_PATTERN_STEPS;

describe("patternSteps", () => {
  it.each([
    ["^(a+)+$", 40],
    ["^(a|a)*$", 40],
    ["^(\\w*)*x", 40],
    ["^(?:a?b?){30}$", 30],
    ["^a*a*a*a*b$", 200],
    ["(a+a+)+b", 40],
    ["^(((((a*)*)*)*)*)*$", 8],
    // Many branches for one character make a short text costly too
    ["^(?:\\w|[a-z]|[a-f]|[a-e]|[a-d]|[a-c]|[ab]|[a])*$", 12],
    ["(?=(a+)+b)a", 40],
  ])("is over the limit for %s on a text of %i characters", (pattern, length) => {
    expect(tooLong(pattern, `${"a".repeat(length)}!`)).toBe(true);
  });

  it.each([
    ["^[a-z]+(?:-[a-z]+)*$", "a-long-name-with-many-parts-".repeat(10)],
    ["^\\d{4}-\\d{2}-\\d{2}$", "2026-10-15"],
    ["^(https?)://[^/]+/", "https://example.com/a/long/path"],
    ["^[^@]+@[^@]+\\.[^@]+$", "a.name.of.forty.characters@mail.example.com"],
    ["[+*(]{3}", "+*("],
    ["^\\p{L}+$", "é".repeat(200)],
    ["^(?<year>\\d+)\\b[^]$", "2026 "],
    ["^(a+)+$", "aaaaaaaaaa!"],
    ["^.{1,20}$", "😀".repeat(20)],
    ["^\\uD83D\\uDE00+$", "😀".repeat(20)],
  ])("is under the limit for %s", (pattern, text) => {
    expect(tooLong(pattern, text)).toBe(false);
  });

  it("counts each way of an exponential pattern, so one more character doubles the count", () => {
    const steps = (length: number): number => patternSteps("^(a+)+$", "a".repeat(length));
    expect(steps(13) / steps(12)).toBeGreaterThan(1.9);
  });

  it.each(["(a)\\1", "(?<name>a)\\k<name>", "(?<=a)b", "(?i:a)", "(a", "a)", `${"(".repeat(50_000)}${")".repeat(50_000)}`])("is over the limit for a part that it does not know: %.20s", (pattern) => {
    expect(tooLong(pattern, "ab")).toBe(true);
  });

  it.each(["(?:){1000000000}", "(a?){1000000000}", "(?:(?:){0,1000000}){1000000}"])("ends soon for %s", (pattern) => {
    const start = performance.now();
    expect(tooLong(pattern, "b")).toBe(true);
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it("the count grows with the work of a long pattern and of a long text", () => {
    expect(patternSteps("^a$".padEnd(2_000, "b"), "")).toBeGreaterThan(1_999);
    expect(patternSteps("^a", "b".repeat(2_000))).toBeGreaterThan(1_999);
  });
});
