/** The comparison of the paths of a member with the target (`join-paths.ts`), with no git. */

import { describe, expect, it } from "vitest";
import { isLost, missingPart, pathHolds, rawChanges, rawHistory, treeStates, type PathChange, type PathFacts, type PathState } from "./join-paths.js";

const id = (letter: string): string => letter.repeat(40);
const NONE = "0".repeat(40);
const file = (letter: string, mode = "100644"): PathState => ({ mode, id: id(letter) });
const states = (state: PathState | undefined): ReadonlyMap<string, PathState> => new Map(state === undefined ? [] : [["x", state]]);
const facts = (target: PathState | undefined, join: PathState | undefined = target, joined = true): PathFacts => ({
  target: states(target),
  join: states(join),
  targetIds: new Set(target === undefined ? [] : [target.id]),
  joined,
});

describe("the output of git", () => {
  it("gives the two states of each path, also of a path with a line end", () => {
    expect(rawChanges(`:100644 100755 ${id("a")} ${id("b")} M\0one\ntwo.ts\0:000000 100644 ${NONE} ${id("c")} A\0new\0:100644 000000 ${id("d")} ${NONE} D\0old\0`)).toEqual([
      { path: "one\ntwo.ts", from: file("a"), to: file("b", "100755") },
      { path: "new", from: undefined, to: file("c") },
      { path: "old", from: file("d"), to: undefined },
    ]);
    expect(rawChanges("")).toEqual([]);
    expect(() => rawChanges("::100644 combined\0x\0")).toThrow(/raw diff that this package does not read/);
  });

  it("gives the state of each path of a tree", () => {
    expect([...treeStates(`100644 blob ${id("a")}\ta\tb.ts\u0000120000 blob ${id("b")}\tlink\0`)]).toEqual([
      ["a\tb.ts", file("a")],
      ["link", file("b", "120000")],
    ]);
  });

  it("gives the count of the parents of each commit of a log, and its changes", () => {
    const change = `:100644 100644 ${id("a")} ${id("b")} M\0x\0`;
    const history = rawHistory(`\u0001${id("1")}\0\n${change}\0\u0001${id("1")} ${id("2")}\0${change}\0\u0001${id("3")}\0`);
    expect(history.map(({ parents, changes }) => [parents, changes.length])).toEqual([
      [1, 1],
      [2, 1],
      [1, 0],
    ]);
    expect(history[0]?.changes[0]).toEqual({ path: "x", from: file("a"), to: file("b") });
  });
});

describe("the part that the target does not have", () => {
  const changed: PathChange = { path: "x", from: file("a"), to: file("b") };

  it("is the file, the content, the deletion or the mode", () => {
    expect(missingPart(changed, facts(file("b")))).toBeUndefined();
    expect(missingPart(changed, facts(file("a")))).toBe("content");
    expect(missingPart(changed, facts(undefined))).toBe("file");
    expect(missingPart({ ...changed, to: undefined }, facts(file("a")))).toBe("deletion");
    expect(missingPart({ ...changed, to: undefined }, facts(undefined))).toBeUndefined();
    expect(missingPart({ ...changed, to: file("a", "100755") }, facts(file("a")))).toBe("mode");
    expect(missingPart({ ...changed, to: file("a", "100755") }, facts(file("c", "100755")))).toBeUndefined();
  });

  it("is nothing when another path of the target has the content", () => {
    expect(missingPart(changed, { ...facts(undefined), targetIds: new Set([id("b")]) })).toBeUndefined();
  });

  it("is a loss only when no later commit changed it, and a merge is no such commit", () => {
    const back = (parents: number) => [{ parents, changes: [{ path: "x", from: file("b"), to: file("a") }] }];
    expect(isLost(changed, "content", facts(file("a")), [])).toBe(true);
    expect(isLost(changed, "content", facts(file("a")), back(2))).toBe(true);
    expect(isLost(changed, "content", facts(file("a")), back(1))).toBe(false);
    expect(isLost(changed, "content", facts(file("a")), [{ parents: 1, changes: [{ path: "y", from: file("b"), to: file("a") }] }])).toBe(true);
  });

  it("is a loss after a good join only when the target has the state from before the member", () => {
    expect(isLost(changed, "content", facts(file("a"), file("b")), [])).toBe(true);
    expect(isLost(changed, "content", facts(file("c"), file("b")), [])).toBe(false);
    // A member that is not in the join has no history
    expect(isLost(changed, "content", facts(file("c"), file("c"), false), [])).toBe(false);
  });
});

it("names 10 lost paths, and the count of the others", () => {
  const lost = Array.from({ length: 12 }, (_, at) => ({ path: `${at}.png`, lost: "file" as const }));
  expect(pathHolds(lost)).toHaveLength(11);
  expect(pathHolds(lost)[10]).toBe("2 more paths of the member are lost");
  expect(pathHolds([])).toEqual([]);
});
