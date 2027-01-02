// The patterns of the label rules: the stars, the groups, the attributes of a record and the work of a match.
import { globToRegExp } from "@mark1russell7/files/glob";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ruleMatches, valueMatches, type LabelRule, type Subject } from "./index.js";

const rule = (when: LabelRule["when"]): LabelRule => ({ when, workspace: "lab", why: "x" });

describe("the match of one value", () => {
  it("matches a star with each text, also with a text that has a slash", () => {
    for (const pattern of ["*", "a/*", "*/c", "a*c", "a/b/c", " A/B/* "]) expect(valueMatches("a/b/c", pattern)).toBe(true);
    for (const pattern of ["b/*", "a/b", "a/*/c/d", "*b"]) expect(valueMatches("a/b/c", pattern)).toBe(false);
    expect(valueMatches(undefined, "*")).toBe(false);
  });

  it("does not use one character for the start and for the end of a pattern", () => {
    expect(valueMatches("aba", "ab*ba")).toBe(false);
    expect(valueMatches("abba", "ab*ba")).toBe(true);
    expect(valueMatches("ab", "a*b*b")).toBe(false);
  });

  it("gives the answer of the regular expression of the glob for each pattern of texts and stars", () => {
    const text = fc.string({ unit: fc.constantFrom("a", "b", ".", "("), maxLength: 8 });
    fc.assert(
      fc.property(fc.array(text, { minLength: 1, maxLength: 5 }), text, (parts, value) => {
        const pattern = parts.join("*");
        expect(valueMatches(value, pattern)).toBe(globToRegExp(pattern).test(value));
      }),
      { seed: seedOf("access/patterns/star"), numRuns: 2000 },
    );
  });

  it("matches a pattern of 60 stars with a long text that almost matches", () => {
    // A regular expression of this pattern does not end in the time of the test
    expect(valueMatches("a".repeat(5000), `${"*a".repeat(60)}b`)).toBe(false);
  });

  it("matches a pattern with a set or a group", () => {
    expect(valueMatches("notes-2", "notes-[0-9]")).toBe(true);
    expect(valueMatches("journal", "{journal,diary}")).toBe(true);
    expect(valueMatches("x", "{journal,diary}")).toBe(false);
  });
});

describe("the match of a rule", () => {
  it("reads only the own text fields of a record", () => {
    expect(ruleMatches(rule({ constructor: "*" }), {})).toBe(false);
    expect(ruleMatches(rule({ toString: "*" }), { type: "doc" })).toBe(false);
    for (const value of [7, null, {}, ["doc"]]) expect(ruleMatches(rule({ type: "*" }), { type: value } as unknown as Subject)).toBe(false);
    expect(ruleMatches(rule({ type: "doc" }), { type: "DOC" })).toBe(true);
    expect(ruleMatches(rule({ type: "doc" }), Object.create({ type: "doc" }) as Subject)).toBe(false);
  });

  it("reads the patterns of a rule one time", () => {
    let reads = 0;
    const counted: LabelRule = {
      workspace: "lab",
      why: "x",
      get when() {
        reads += 1;
        return { type: "doc" };
      },
    };
    for (const type of ["doc", "folder", "doc"]) ruleMatches(counted, { type });
    expect(reads).toBe(1);
  });
});
