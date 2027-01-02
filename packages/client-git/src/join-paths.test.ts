/** The comparison of the paths of a member with the target (`join-paths.ts`), with no git. */

import { describe, expect, it } from "vitest";
import { isLost, keptWithNewName, mergedIds, missingParts, modeIsLost, movePaths, movesByMerge, pathHolds, pathsAfter, rawChanges, rawHistory, treeStates, type PathChange, type PathFacts, type PathState } from "./join-paths.js";

const id = (letter: string): string => letter.repeat(40);
const NONE = "0".repeat(40);
const file = (letter: string, mode = "100644"): PathState => ({ mode, id: id(letter) });
const states = (state: PathState | undefined): ReadonlyMap<string, PathState> => new Map(state === undefined ? [] : [["x", state]]);
const facts = (target: PathState | undefined, join: PathState | undefined = target, joined = true): PathFacts => ({
  target: states(target),
  join: states(join),
  targetPaths: new Map(target === undefined ? [] : [[target.id, ["x"]]]),
  base: states(file("a")),
  changes: [],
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
    const history = rawHistory(`\u0001${id("7")} ${id("1")}\0\n${change}\0\u0001${id("8")} ${id("1")} ${id("2")}\0${change}\0\u0001${id("9")} ${id("3")}\0`);
    expect(history.map(({ parents, changes }) => [parents, changes.length])).toEqual([
      [1, 1],
      [2, 1],
      [1, 0],
    ]);
    expect(history.map(({ commit }) => commit)).toEqual([id("7"), id("8"), id("9")]);
    expect(history[0]?.changes[0]).toEqual({ path: "x", from: file("a"), to: file("b") });
  });
});

it("gives the paths of a file after the renames of it, or of a file in the same folder", () => {
  const renames = new Map([["old/one.ts", "next/one.ts"], ["top.ts", "src/top.ts"]]);
  const tree = (...paths: readonly string[]): ReadonlyMap<string, PathState> => new Map(paths.map((path) => [path, file("a")]));
  const target = tree("next/one.ts", "next/new.ts", "src/top.ts", "src/new.ts");
  const at = { target, base: tree("old/one.ts", "top.ts"), changes: [] };
  expect(pathsAfter("old/one.ts", renames, at)).toEqual(["next/one.ts"]);
  expect(pathsAfter("old/new.ts", renames, at)).toEqual(["next/new.ts"]);
  expect(pathsAfter("new.ts", renames, at)).toEqual(["src/new.ts"]);
  expect(pathsAfter("old/deep/new.ts", renames, at)).toEqual([]);
  // A folder moves with the folder above it, when no old file is left there
  const deep = { ...at, target: new Map([...target, ["next/deep/new.ts", file("a")]]) };
  expect(pathsAfter("old/deep/new.ts", renames, deep)).toEqual(["next/deep/new.ts"]);
  expect(pathsAfter("old/deep/new.ts", renames, { ...deep, target: new Map([...deep.target, ["old/other/two.ts", file("a")]]), base: tree("old/one.ts", "old/other/two.ts") })).toEqual([]);
  // The path is not on the target, it existed before, the member wrote it, or the old folder still has an old file
  expect(pathsAfter("old/other.ts", renames, at)).toEqual([]);
  expect(pathsAfter("old/new.ts", renames, { ...at, base: tree("old/one.ts", "next/new.ts") })).toEqual([]);
  expect(pathsAfter("old/new.ts", renames, { ...at, changes: [{ path: "next/new.ts", from: undefined, to: file("a") }] })).toEqual([]);
  expect(pathsAfter("old/new.ts", renames, { ...at, target: new Map([...target, ["old/two.ts", file("a")]]), base: tree("old/one.ts", "old/two.ts") })).toEqual([]);
});

describe("the part that the target does not have", () => {
  const changed: PathChange = { path: "x", from: file("a"), to: file("b") };

  it("is the file, the content, the deletion or the mode", () => {
    expect(missingParts(changed, facts(file("b")))).toEqual([]);
    expect(missingParts(changed, facts(file("a")))).toEqual(["content"]);
    expect(missingParts(changed, facts(undefined))).toEqual(["file"]);
    expect(missingParts({ ...changed, to: undefined }, facts(file("a")))).toEqual(["deletion"]);
    expect(missingParts({ ...changed, to: undefined }, facts(undefined))).toEqual([]);
    expect(missingParts({ ...changed, to: file("a", "100755") }, facts(file("a")))).toEqual(["mode"]);
    expect(missingParts({ ...changed, to: file("a", "100755") }, facts(file("c", "100755")))).toEqual([]);
  });

  it("is the content and the mode when the member changed the two", () => {
    expect(missingParts({ ...changed, to: file("b", "100755") }, facts(file("c")))).toEqual(["content", "mode"]);
    expect(missingParts({ path: "x", from: undefined, to: file("b", "100755") }, facts(file("c")))).toEqual(["content", "mode"]);
  });

  it("is nothing when the content of a member outside the join moved, but a second file with the content is no move", () => {
    const moved: PathFacts = { ...facts(undefined, undefined, false), targetPaths: new Map([[id("b"), ["y"]]]) };
    expect(missingParts(changed, moved)).toEqual([]);
    expect(missingParts(changed, { ...moved, base: new Map([["y", file("b")]]) })).toEqual(["file"]);
    expect(missingParts(changed, { ...moved, base: new Map([["y", file("c")]]) })).toEqual([]);
    expect(missingParts(changed, { ...moved, changes: [{ path: "y", from: undefined, to: file("b") }] })).toEqual(["file"]);
  });

  it("is nothing when the content moved after the join, or when a merge moved it", () => {
    const twin: PathFacts = { ...facts(undefined), targetPaths: new Map([[id("b"), ["y"]]]) };
    // The join has the file at its path
    expect(missingParts(changed, { ...twin, join: states(file("b")) })).toEqual([]);
    // The join has it at the two paths already
    expect(missingParts(changed, { ...twin, join: new Map([["x", file("b")], ["y", file("b")]]) })).toEqual(["file"]);
    // The join does not have it at its path: the history decides
    expect(missingParts(changed, twin)).toEqual(["file"]);
    const made = { commit: "1", parents: 2, changes: [{ path: "y", from: undefined, to: file("b") }] };
    expect(movePaths(changed, twin)).toEqual(["y"]);
    expect(movesByMerge([changed], twin, [made], new Map()).size).toBe(0);
    expect([...movesByMerge([changed], twin, [made, made], new Map())]).toEqual([["x", "y"]]);
    expect(movesByMerge([{ ...changed, to: undefined }], twin, [made, made], new Map()).size).toBe(0);
    // A new file moves only with its folder, and two files do not have one new path
    const added = (path: string): PathChange => ({ path, from: undefined, to: file("b") });
    expect(movesByMerge([added("x")], twin, [made, made], new Map()).size).toBe(0);
    expect([...movesByMerge([changed, { ...changed, path: "w" }, added("v")], twin, [made, made], new Map([["v", ["y"]]]))]).toEqual([["v", "y"]]);
  });

  it("is a deletion or a mode at the new path of the file", () => {
    const moved: PathFacts = { ...facts(undefined), target: new Map([["y", file("a")]]), join: new Map([["y", file("a")]]) };
    expect(missingParts({ ...changed, to: undefined }, moved, ["y"])).toEqual(["deletion"]);
    const mode: PathChange = { ...changed, to: file("a", "100755") };
    expect(missingParts(mode, moved)).toEqual([]);
    expect(missingParts(mode, moved, ["y"])).toEqual(["mode"]);
    expect(missingParts(mode, { ...moved, target: new Map([["y", file("c", "100755")]]) }, ["y"])).toEqual([]);

    const back = { commit: "2", parents: 1, changes: [{ path: "y", from: file("a", "100755"), to: file("a") }] };
    expect([modeIsLost(mode, "y", moved, []), modeIsLost(mode, "y", moved, [back]), modeIsLost(mode, "y", moved, [{ ...back, parents: 2 }]), modeIsLost(changed, "y", moved, [])]).toEqual([true, false, true, false]);
  });

  it("is a deletion at the new path only when a commit of another side took the old path away", () => {
    const took = { commit: "1", parents: 1, changes: [{ path: "x", from: file("a"), to: undefined }] };
    expect(keptWithNewName("x", ["z"], [took], [])).toBe(true);
    expect(keptWithNewName("x", ["z"], [took], [{ ...took, commit: "2" }])).toBe(true);
    expect(keptWithNewName("y", ["z"], [took], [])).toBe(false);
    expect(keptWithNewName("x", ["z"], [{ ...took, parents: 2 }, { ...took, changes: [changed] }], [])).toBe(false);
    // A later commit took it away: a rename tells that the merge kept the file, and a removal or a restored file does not
    const renamed = { ...took, changes: [...took.changes, { path: "z", from: undefined, to: file("a") }] };
    const restored = { commit: "0", parents: 1, changes: [{ path: "x", from: undefined, to: file("a") }] };
    expect([keptWithNewName("x", ["z"], [took], [took]), keptWithNewName("x", ["z"], [took], [renamed]), keptWithNewName("x", ["z"], [took], [renamed, restored])]).toEqual([false, true, false]);
  });

  it("is no loss when a later commit changed the content that a merge made from the member and another side", () => {
    const merge = (commit: string, from: string, to: string) => ({ commit, parents: 2, changes: [{ path: "x", from: file(from), to: file(to) }] });
    // The merge 1 differs from its two parents. The merge 2 has the content of one parent
    const merges = [merge("1", "b", "d"), merge("1", "c", "d"), merge("2", "b", "e")];
    expect(mergedIds("x", merges)).toEqual([id("d")]);
    expect(mergedIds("y", merges)).toEqual([]);
    const later = [...merges, { commit: "3", parents: 1, changes: [{ path: "x", from: file("d"), to: file("f") }] }];
    expect(isLost(changed, "content", facts(file("f")), later)).toBe(true);
    expect(isLost(changed, "content", facts(file("f")), later, new Set([id("d")]))).toBe(false);
    // The join has the content of the merge, and the change came after the join
    expect(isLost(changed, "content", facts(file("f"), file("d")), merges, new Set([id("d")]))).toBe(false);
  });

  it("is a loss only when no later commit changed it, and a merge is no such commit", () => {
    const back = (parents: number) => [{ commit: "1", parents, changes: [{ path: "x", from: file("b"), to: file("a") }] }];
    expect(isLost(changed, "content", facts(file("a")), [])).toBe(true);
    expect(isLost(changed, "content", facts(file("a")), back(2))).toBe(true);
    expect(isLost(changed, "content", facts(file("a")), back(1))).toBe(false);
    expect(isLost(changed, "content", facts(file("a")), [{ commit: "1", parents: 1, changes: [{ path: "y", from: file("b"), to: file("a") }] }])).toBe(true);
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
