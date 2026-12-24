// The record of a project, its members, its joins and its ledger entries. The people, the workspaces and the records are made up.
import fc from "fast-check";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import {
  foldProject,
  foldProjects,
  LEDGER_TEXT_MAX,
  ledgerEntryOf,
  ledgerText,
  ledgerWords,
  memberFacts,
  projectGroups,
  projectOf,
  rootProject,
  withMembers,
  withoutMembers,
  type Project,
  type ProjectMember,
} from "./index.js";

/** The seeds of the properties. `SEED=<n>` gives other seeds, and a failure prints its seed. */
const SEEDS = seedsFrom(process.env["SEED"], [seedOf("projects") | 0]);
const at = "2026-12-14T03:00:00Z";
const note = (ref: string) => ({ kind: "note", ref });
const empty: Project = { id: "20261214-030000-a", name: "P", workspaceId: "garden", members: [], by: "ann", at };

describe("the record of a project", () => {
  it("keeps a member of a kind that it does not know, and drops a value that is not a member", () => {
    const stored = { ...empty, members: [{ kind: "app", ref: "board", at, by: "ann" }, { kind: 3 }, null, { kind: "note", ref: "r1" }] };
    expect(projectOf(stored)?.members).toEqual([{ kind: "app", ref: "board", at, by: "ann" }, { kind: "note", ref: "r1", at: "", by: "" }]);
    expect(projectOf({ ...stored, workspaceId: undefined })).toBeUndefined();
    expect(projectOf(null)).toBeUndefined();
  });

  it("reads each optional field, and leaves out a bad one", () => {
    const full = { ...empty, goal: "Grow.", main: note("r1"), mergedInto: "b" };
    expect(projectOf(full)).toEqual(full);
    expect(projectOf({ ...full, goal: 1, main: "r1", mergedInto: null })).toEqual(empty);
  });

  it("adds a member one time, and gives the same object for no change", () => {
    const one = withMembers(empty, [note("r1"), note("r1")], "ann", at);
    expect(one.members).toEqual([{ kind: "note", ref: "r1", at, by: "ann" }]);
    expect(withMembers(one, [note("r1")], "bo", at)).toBe(one);
    expect(withoutMembers(one, [note("r2")])).toBe(one);
  });

  it("has no main member after the main member leaves", () => {
    const two: Project = { ...withMembers(empty, [note("r1"), note("r2")], "ann", at), main: note("r1") };
    expect(withoutMembers(two, [note("r2")]).main).toEqual(note("r1"));
    expect(withoutMembers(two, [note("r1")])).not.toHaveProperty("main");
  });
});

describe("the joins of projects", () => {
  const project = (id: string, mergedInto?: string, refs: readonly string[] = [], extra: Partial<Project> = {}): Project => ({
    id,
    name: `The name of ${id}`,
    workspaceId: "garden",
    at,
    by: "ann",
    members: refs.map((ref): ProjectMember => ({ ...note(ref), at, by: id })),
    ...(mergedInto === undefined ? {} : { mergedInto }),
    ...extra,
  });
  const rootOf = (id: string, projects: readonly Project[]): string => {
    const byId = new Map(projects.map((one) => [one.id, one] as const));
    return rootProject(byId.get(id)!, byId).id;
  };

  it("finds the end of a chain, stops at a link to no project, and ends a loop of broken data", () => {
    const chain = [project("a", "b"), project("b", "c"), project("c"), project("d", "gone")];
    expect(["a", "b", "c", "d"].map((id) => rootOf(id, chain))).toEqual(["c", "c", "c", "d"]);
    const loop = [project("x", "z"), project("y", "x"), project("z", "y"), project("w", "x")];
    expect(["w", "x", "y", "z"].map((id) => rootOf(id, loop))).toEqual(["x", "x", "x", "x"]);
  });

  it("puts each record in one group, for each set of links (a property)", () => {
    const links = fc.array(fc.option(fc.nat(7), { nil: undefined }), { minLength: 1, maxLength: 7 });
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(links, (into) => {
          const projects = into.map((to, n) => project(`p${n}`, to === undefined ? undefined : `p${to}`, [`t${n}`, "shared"]));
          const groups = projectGroups(projects);
          expect([...groups.values()].flat().map((one) => one.id).sort()).toEqual(projects.map((one) => one.id).sort());
          for (const [root, group] of groups) expect(group[0].id).toBe(root);
          const folded = foldProjects(projects);
          for (const one of folded) expect(new Set(one.members.map((member) => member.ref)).size).toBe(one.members.length);
          expect(new Set(folded.flatMap((one) => one.members.map((member) => member.ref))).size).toBe(projects.length + 1);
        }),
        { seed, numRuns: 300 },
      );
    }
  });

  it("keeps the main member of the project that stands, and takes the one of a joined project only when it has none", () => {
    const joined = project("a", "b", ["t1"], { main: note("t1") });
    expect(foldProjects([joined, project("b", undefined, ["t2"], { main: note("t2") })])[0]!.main).toEqual(note("t2"));
    expect(foldProjects([joined, project("b")])[0]!.main).toEqual(note("t1"));
  });

  it("leaves a project of the group out of its members, and names each join", () => {
    const holds = project("b", undefined, [], { members: [{ kind: "project", ref: "a", at, by: "ann" }, { kind: "project", ref: "z", at, by: "ann" }] });
    const folded = foldProject([holds, project("a", "b", ["t1"]), project("c", "a")]);
    expect(folded.members.map((member) => member.ref)).toEqual(["z", "t1"]);
    expect(folded.joined).toEqual([{ id: "a", name: "The name of a", into: "b" }, { id: "c", name: "The name of c", into: "a" }]);
  });
});

describe("the entries of the ledger", () => {
  it("gives a fact for each member that went or came, with its title in one line", () => {
    const before = withMembers(empty, [note("r1"), note("r2")], "ann", at);
    const after = withMembers(withoutMembers(before, [note("r1")]), [note("r3")], "bo", at);
    const facts = memberFacts(before, after, "bo", (member) => `The  title\nof ${member.ref}`);
    expect(facts).toEqual([
      { kind: "member", change: "removed", ref: "r1", member: "note", text: "The title of r1", by: "bo" },
      { kind: "member", change: "added", ref: "r3", member: "note", text: "The title of r3", by: "bo" },
    ]);
    expect(ledgerText("x".repeat(LEDGER_TEXT_MAX + 40)).length).toBeLessThanOrEqual(LEDGER_TEXT_MAX);
  });

  it("reads a stored entry, and gives undefined for a value that is not an entry", () => {
    const entry = { id: "e1", project: "a", at, kind: "merge", change: "merged", ref: "b", text: "B", by: "ann", into: "a" } as const;
    expect(ledgerEntryOf(entry)).toEqual(entry);
    expect(ledgerEntryOf({ ...entry, text: 3, by: null, into: 1, member: "note" })).toEqual({ id: "e1", project: "a", at, kind: "merge", change: "merged", ref: "b", text: "", by: "", member: "note" });
    for (const bad of [null, { ...entry, id: 1 }, { ...entry, kind: "song" }, { ...entry, change: "sung" }, { ...entry, at: undefined }]) expect(ledgerEntryOf(bad)).toBeUndefined();
  });

  it("gives the words of each change", () => {
    expect(ledgerWords({ kind: "merge", change: "merged" })).toBe("merged a project into this one");
    expect(ledgerWords({ kind: "merge", change: "split" })).toBe("split a project from this one");
    expect(ledgerWords({ kind: "member", change: "changed" })).toBe("changed a member");
  });
});
