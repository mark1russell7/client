/**
 * The parser of `git diff --name-status -z`. The property tests take their seeds from `rigor-generators`, so each run
 * checks the same cases. A test-local writer makes the text as git writes it: this is the model that the parser must invert.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { nameStatusArgs, parseNameStatus } from "./nameStatus.js";
import type { GitNameStatusEntry, GitNameStatusInput } from "../../types.js";

/** The number of runs of each property. */
const RUNS = 300;

/** One change, before the text: the entry of the parser. */
type Change = GitNameStatusEntry;

/** This function writes the text of `git diff --name-status -z` for a set of changes, as git writes it. */
function writeNameStatus(changes: readonly Change[]): string {
  return changes
    .map((change) => {
      if (change.from !== undefined) return [`${change.code}${String(change.score ?? 100).padStart(3, "0")}`, change.from, change.path].join("\0") + "\0";
      return `${change.code}\0${change.path}\0`;
    })
    .join("");
}

/** A path as git can hold it: any text with no NUL byte and no empty text. Spaces, non-ASCII text, quotes and line ends included. */
const path: fc.Arbitrary<string> = fc.oneof(
  fc.string({ unit: "grapheme", minLength: 1, maxLength: 16 }),
  fc.constantFrom("a b.txt", "café menu.txt", "日本語/ファイル.ts", "tab\there", "new\nline", 'quo"te', "-dash", "emoji 😀/x", "back\\slash", "sp  ace "),
  fc.array(fc.constantFrom("é", "ß", " ", "日", "a", "/", "."), { minLength: 1, maxLength: 10 }).map((parts) => parts.join("")),
).filter((text) => text !== "" && !text.includes("\0"));

const plain: fc.Arbitrary<Change> = fc
  .tuple(fc.constantFrom<[GitNameStatusEntry["status"], string]>(["added", "A"], ["modified", "M"], ["deleted", "D"], ["typechange", "T"], ["unmerged", "U"]), path)
  .map(([[status, code], p]) => ({ status, code, path: p }));

const moved: fc.Arbitrary<Change> = fc
  .tuple(fc.constantFrom<[GitNameStatusEntry["status"], string]>(["renamed", "R"], ["copied", "C"]), path, path, fc.integer({ min: 0, max: 100 }))
  .map(([[status, code], from, p, score]) => ({ status, code, path: p, from, score }));

describe("parseNameStatus", () => {
  it("gives the set of changes back from its text, for adds, edits, deletes and type changes", () => {
    fc.assert(
      fc.property(fc.array(plain, { maxLength: 12 }), (changes) => {
        expect(parseNameStatus(writeNameStatus(changes))).toEqual(changes);
      }),
      { seed: seedOf("git nameStatus: plain"), numRuns: RUNS },
    );
  });

  it("gives the set back also with renames and copies: the old path, the new path and the similarity", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(plain, moved), { maxLength: 12 }), (changes) => {
        expect(parseNameStatus(writeNameStatus(changes))).toEqual(changes);
      }),
      { seed: seedOf("git nameStatus: renames"), numRuns: RUNS },
    );
  });

  it("gives a rename of --no-renames as a delete and an add", () => {
    fc.assert(
      fc.property(path, path, (from, to) => {
        const text = `D\0${from}\0A\0${to}\0`;
        expect(parseNameStatus(text)).toEqual([
          { status: "deleted", code: "D", path: from },
          { status: "added", code: "A", path: to },
        ]);
      }),
      { seed: seedOf("git nameStatus: no renames"), numRuns: RUNS },
    );
  });

  it("gives an unknown status as a removed path, and keeps its text", () => {
    fc.assert(
      fc.property(fc.constantFrom("X", "B", "Z", "?", "x"), path, path, (letter, unknown, after) => {
        expect(parseNameStatus(`${letter}\0${unknown}\0M\0${after}\0`)).toEqual([
          { status: "deleted", code: letter, path: unknown },
          { status: "modified", code: "M", path: after },
        ]);
      }),
      { seed: seedOf("git nameStatus: unknown"), numRuns: RUNS },
    );
  });

  it("stops at a text cut between two fields and gives the whole entries before it", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(plain, moved), { minLength: 1, maxLength: 8 }), fc.nat(), (changes, cut) => {
        const text = writeNameStatus(changes);
        const ends = Array.from({ length: text.length }, (_, index) => index).filter((index) => text.charCodeAt(index) === 0).map((index) => index + 1);
        const parsed = parseNameStatus(text.slice(0, ends[cut % ends.length]));
        // The result is a prefix of the full set, with no wrong entry
        expect(parsed).toEqual(changes.slice(0, parsed.length));
      }),
      { seed: seedOf("git nameStatus: cut"), numRuns: RUNS },
    );
  });

  it("gives nothing for an empty output", () => {
    expect(parseNameStatus("")).toEqual([]);
  });

  it("has no score for a rename with no number", () => {
    expect(parseNameStatus("R\0a\0b\0")).toEqual([{ status: "renamed", code: "R", path: "b", from: "a" }]);
  });
});

describe("nameStatusArgs", () => {
  const input = (more: Partial<GitNameStatusInput> = {}): GitNameStatusInput => ({ staged: false, renames: true, ...more });

  it("asks for renames or not, with -z", () => {
    expect(nameStatusArgs(input())).toEqual(["diff", "--name-status", "-z", "--find-renames", "--"]);
    expect(nameStatusArgs(input({ renames: false, ref: "main", to: "HEAD", paths: ["a b"] }))).toEqual(["diff", "--name-status", "-z", "--no-renames", "main", "HEAD", "--", "a b"]);
    expect(nameStatusArgs(input({ staged: true }))).toContain("--cached");
  });

  it("refuses a ref that is an option", () => {
    expect(() => nameStatusArgs(input({ ref: "--output=x" }))).toThrow(/Invalid ref/);
    expect(() => nameStatusArgs(input({ to: "--output=x" }))).toThrow(/Invalid to/);
  });
});
