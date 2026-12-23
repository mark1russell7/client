// The procedures people.projects.*: the members, the merges, the ledger and the shares, as each person reads them.
import { describe, expect, it } from "vitest";
import type { LedgerAnswer, ProjectAnswer, ProjectsStore, ProjectSummary, ShareAnswer, SharesAnswer } from "../src/index.js";
import { memoryProjectsStore, ProjectEngine, WorkspaceEngine, memoryWorkspacesStore } from "../src/index.js";
import { membershipOf } from "../src/projects/index.js";
import { club, MODEL, note, refs, refusal, sub, table, type Host } from "./host.js";

const names = async (host: Host, person: string): Promise<string[]> => (await host.call<{ projects: ProjectSummary[] }>(person, "projects.list")).projects.map((one) => one.name);
const change = (host: Host, person: string, what: "add" | "remove", project: string, ...members: ReturnType<typeof note>[]): Promise<ProjectAnswer> => host.call(person, `projects.${what}`, { project, members });
const merge = (host: Host, person: string, project: string, into: string): Promise<ProjectAnswer> => host.call(person, "projects.merge", { project, into });
const split = (host: Host, person: string, project: string): Promise<ProjectAnswer> => host.call(person, "projects.split", { project });
const words = (entries: LedgerAnswer["entries"]): string[] => entries.map((entry) => `${entry.kind} ${entry.change} ${entry.text}`);

/** A club where Shed reads as Garden does: each reader of Garden is also a reader of Shed. */
const OPEN_SHED = { ...MODEL, workspaces: MODEL.workspaces.map((one) => (one.id === "shed" ? { ...one, members: [...one.members, { person: "bo", role: "member" as const }] } : one)) };

describe("a new project", () => {
  it("has its members one time each, a goal, a main member and its ledger", async () => {
    const host = club();
    const { project, changed } = await host.call<ProjectAnswer>("bo", "projects.create", { name: " Beds ", workspace: "garden", goal: "Six beds.", members: [note("plan"), note("plan"), table("plants")], main: note("plan") });
    expect(project).toMatchObject({ name: "Beds", workspace: "garden", goal: "Six beds.", main: note("plan"), by: "bo", writes: true, joined: [] });
    expect(project.members).toMatchObject([{ ref: "plan", title: "Plan of the beds", url: "/notes/plan", by: "bo" }, { ref: "plants", title: "Plants" }]);
    expect(project.counts).toEqual([{ kind: "note", title: "Notes", count: 1 }, { kind: "table", title: "Tables", count: 1 }]);
    expect(changed).toBe(3);
    expect(await host.get("ann", project.id)).toEqual(project);
    expect(words(await host.ledger("bo", project.id))).toEqual(["member added Plants", "member added Plan of the beds", "project made Beds"]);
  });

  it("goes to the one workspace that the person writes, and asks a person with more than one", async () => {
    const host = club();
    expect((await host.call<ProjectAnswer>("di", "projects.create", { name: "Racks" })).project.workspace).toBe("shed");
    expect(await refusal(host.call("bo", "projects.create", { name: "Racks" }))).toMatch(/garden/);
    expect(await refusal(host.call("gus", "projects.create", { name: "Racks" }))).not.toMatch(/garden|shed/);
  });

  it("needs a workspace that the person writes, a name, and a main member that is a member", async () => {
    const host = club();
    expect(await refusal(host.call("ed", "projects.create", { name: "Racks", workspace: "shed" }))).toBe('FORBIDDEN: you do not write the workspace "shed".');
    expect(await refusal(host.call("ed", "projects.create", { name: "Racks", workspace: "garden" }))).toBe('NOT_FOUND: "garden" is not a workspace that you read.');
    expect(await refusal(host.call("bo", "projects.create", { name: "  ", workspace: "garden" }))).toMatch(/VALIDATION/);
    expect(await refusal(host.call("bo", "projects.create", { name: "Beds", workspace: "garden", main: note("plan") }))).toMatch(/^VALIDATION_ERROR: /);
    expect(await names(host, "ann")).toEqual([]);
  });

  it("takes no record that the person does not read, and writes nothing for one bad record", async () => {
    const host = club();
    for (const bad of [note("keys"), note("nothing"), { kind: "song", ref: "x" }, sub("20260101-000000-a")]) {
      expect(await refusal(host.call("bo", "projects.create", { name: "Beds", workspace: "garden", members: [note("plan"), bad] }))).toBe(`NOT_FOUND: unknown ${bad.kind} "${bad.ref}".`);
    }
    expect(await names(host, "bo")).toEqual([]);
  });

  it("takes a personal record only when no other person reads the project", async () => {
    const host = club();
    expect(await refusal(host.project("bo", "Beds", "garden", [note("diary")]))).toBe('CONFLICT: "Diary of bo" cannot join: it is personal, and other people read the workspace "garden".');
    expect(refs(await host.get("bo", await host.project("bo", "Mine", "nook", [note("diary")])))).toEqual(["diary"]);
    expect(await refusal(host.project("ann", "Vault", "vault", [note("diary")]))).toBe('NOT_FOUND: unknown note "diary".');
  });
});

describe("a project as each person reads it", () => {
  it("has only the members that the person reads, in each answer, and never tells of a hidden one", async () => {
    const host = club();
    const id = await host.project("ann", "Tools", "shed", [note("tools"), note("plan"), note("keys")]);
    expect(refs(await host.get("ann", id))).toEqual(["tools", "plan", "keys"]);
    const seen = [await host.get("ed", id), await host.call("ed", "projects.list"), await host.ledger("ed", id), await host.call("ed", "projects.shares", { project: id })];
    expect(refs(seen[0] as ProjectAnswer["project"])).toEqual(["tools"]);
    expect(JSON.stringify(seen)).not.toMatch(/plan|beds|keys|garden|vault/iu);
    expect(await refusal(change(host, "di", "remove", id, note("keys")))).toBe('NOT_FOUND: the project has no note "keys".');
    expect(await refusal(change(host, "di", "add", id, note("keys")))).toBe('NOT_FOUND: unknown note "keys".');
  });

  it("is no project for a person outside the workspace, in each call", async () => {
    const host = club();
    const project = await host.project("ann", "Beds", "garden");
    const own = await host.project("di", "Racks", "shed");
    const nothing = `NOT_FOUND: unknown project "${project}".`;
    const calls: readonly [string, object][] = [["get", { project }], ["update", { project, name: "X" }], ["add", { project, members: [note("tools")] }], ["remove", { project, members: [note("tools")] }], ["merge", { project, into: own }], ["merge", { project: own, into: project }], ["split", { project }], ["ledger", { project }], ["shares", { project }], ["share", { project, workspace: "shed", access: ["read"], why: "x" }], ["unshare", { project, workspace: "shed" }]];
    for (const [path, input] of calls) expect([path, await refusal(host.call("di", `projects.${path}`, input))]).toEqual([path, nothing]);
    expect(await names(host, "di")).toEqual(["Racks"]);
    expect(await refusal(host.call(undefined, "projects.list"))).toMatch(/^UNAUTHORIZED: /);
  });

  it("changes only for a person who writes its workspace", async () => {
    const host = club();
    const id = await host.project("di", "Racks", "shed", [note("tools")]);
    expect((await host.get("ed", id)).writes).toBe(false);
    for (const [path, input] of [["update", { name: "X" }], ["add", { members: [table("racks")] }], ["remove", { members: [note("tools")] }], ["split", {}]] as const) {
      expect(await refusal(host.call("ed", `projects.${path}`, { project: id, ...input }))).toMatch(/^FORBIDDEN: /);
    }
  });

  it("lists the projects by name, and the projects of one record", async () => {
    const host = club();
    await host.project("ann", "Winter", "garden", [note("seeds")]);
    await host.project("ann", "Autumn", "garden", [note("seeds"), note("plan")]);
    await host.project("ann", "Keys", "vault", [note("seeds")]);
    expect(await names(host, "bo")).toEqual(["Autumn", "Winter"]);
    const of = async (person: string, ref: object): Promise<string[]> => (await host.call<{ projects: ProjectSummary[] }>(person, "projects.of-record", ref)).projects.map((one) => one.name);
    expect(await of("bo", note("seeds"))).toEqual(["Autumn", "Winter"]);
    expect(await of("ann", note("seeds"))).toEqual(["Autumn", "Keys", "Winter"]);
    expect(await refusal(of("ed", note("seeds")))).toBe('NOT_FOUND: unknown note "seeds".');
  });

  it("asks the host one time for each kind, for a list of many projects", async () => {
    const host = club();
    for (const name of ["A", "B", "C"]) await host.project("ann", name, "garden", [note("plan"), note("seeds"), table("plants")]);
    host.asked.length = 0;
    await names(host, "bo");
    expect(host.asked).toEqual([{ kind: "note", refs: ["plan", "seeds"] }, { kind: "table", refs: ["plants"] }]);
  });
});

describe("a change of a project", () => {
  it("adds and removes members, and writes nothing for no change", async () => {
    const host = club();
    const id = await host.project("bo", "Beds", "garden", [note("plan")]);
    expect((await change(host, "bo", "add", id, note("plan"), note("seeds"))).changed).toBe(1);
    const before = await host.projects.read();
    expect((await change(host, "bo", "add", id, note("seeds"))).changed).toBe(0);
    expect(await host.projects.read()).toEqual(before);
    const { project } = await change(host, "ann", "remove", id, note("plan"));
    expect(refs(project)).toEqual(["seeds"]);
    expect(words(await host.ledger("bo", id)).slice(0, 2)).toEqual(["member removed Plan of the beds", "member added Seeds to buy"]);
    expect(host.records.has("note:plan")).toBe(true);
  });

  it("changes the name, the goal and the main member, and the main member goes with its record", async () => {
    const host = club();
    const id = await host.project("bo", "Beds", "garden", [note("plan"), note("seeds")]);
    const update = (input: object): Promise<ProjectAnswer> => host.call("bo", "projects.update", { project: id, ...input });
    expect((await update({ name: "Big beds", goal: "Six.", main: note("seeds") })).project).toMatchObject({ name: "Big beds", goal: "Six.", main: note("seeds") });
    expect((await update({ name: " Big beds ", goal: "Six.", main: note("seeds") })).changed).toBe(0);
    expect(await refusal(update({ main: note("tools") }))).toBe('NOT_FOUND: the project has no note "tools".');
    expect((await change(host, "bo", "remove", id, note("seeds"))).project).not.toHaveProperty("main");
    await update({ main: note("plan") });
    const { project } = await update({ goal: "", main: null });
    expect(project).not.toHaveProperty("main");
    expect(project).not.toHaveProperty("goal");
    expect((await host.ledger("bo", id)).filter((entry) => entry.change === "changed")).toHaveLength(3);
  });

  it("keeps each field of the stored record that this package does not know", async () => {
    const projects = memoryProjectsStore();
    await projects.commit({ expected: "0", projects: [{ id: "20261201-000000-a", name: "Old", workspaceId: "garden", by: "ann", at: "2026-12-01T00:00:00Z", color: "green" }], added: [], removed: [], entries: [] });
    const host = club({ projects });
    const other = await host.project("ann", "New", "garden");
    await host.call("bo", "projects.update", { project: "20261201-000000-a", name: "Older" });
    await merge(host, "bo", "20261201-000000-a", other);
    await split(host, "bo", "20261201-000000-a");
    expect((await projects.read()).projects[0]).toEqual({ id: "20261201-000000-a", name: "Older", workspaceId: "garden", by: "ann", at: "2026-12-01T00:00:00Z", color: "green" });
  });

  it("makes no loop of projects, also not through a hidden one, which it does not name", async () => {
    const host = club();
    const top = await host.project("ann", "Top", "garden");
    const hidden = await host.project("ann", "Hidden", "vault");
    const low = await host.project("ann", "Low", "garden", [sub(top)]);
    expect(await refusal(change(host, "bo", "add", top, sub(top)))).toMatch(/^CONFLICT: a project cannot hold itself/);
    expect(await refusal(change(host, "bo", "add", top, sub(low)))).toBe('CONFLICT: a project cannot hold itself: the add makes a loop of projects through "Low".');
    await change(host, "ann", "remove", low, sub(top));
    await change(host, "ann", "add", hidden, sub(top));
    await change(host, "ann", "add", low, sub(hidden));
    expect(await refusal(change(host, "bo", "add", top, sub(low)))).toBe('CONFLICT: a project cannot hold itself: the add makes a loop of projects through "Low".');
  });
});

describe("a merge and a split", () => {
  it("shows the members of the two, opens from the old id, and gives each its own members again", async () => {
    const host = club();
    const a = await host.project("bo", "A", "garden", [note("plan")]);
    const b = await host.project("bo", "B", "garden", [note("seeds"), note("plan")]);
    const { project } = await merge(host, "bo", a, b);
    expect(project).toMatchObject({ id: b, name: "B", joined: [{ id: a, name: "A", into: b }] });
    expect(refs(project)).toEqual(["seeds", "plan"]);
    expect(await host.get("bo", a)).toEqual(project);
    expect(await names(host, "bo")).toEqual(["B"]);
    expect((await merge(host, "bo", a, b)).changed).toBe(0);
    // An add through the old link goes to the project that stands. A remove leaves each record that has the member
    expect((await change(host, "bo", "add", a, table("plants"))).project.id).toBe(b);
    expect(refs((await change(host, "bo", "remove", b, note("plan"))).project)).toEqual(["seeds", "plants"]);
    expect(refs((await split(host, "bo", a)).project)).toEqual([]);
    expect(refs(await host.get("bo", b))).toEqual(["seeds", "plants"]);
    expect((await split(host, "bo", b)).changed).toBe(0);
  });

  it("keeps a chain: the split of the middle one takes its own part", async () => {
    const host = club();
    const a = await host.project("bo", "A", "garden", [note("plan")]);
    const b = await host.project("bo", "B", "garden", [note("seeds")]);
    const c = await host.project("bo", "C", "garden", [table("plants")]);
    await merge(host, "bo", a, b);
    await merge(host, "bo", b, c);
    expect(refs(await host.get("bo", a)).sort()).toEqual(["plan", "plants", "seeds"]);
    await split(host, "bo", b);
    expect(refs(await host.get("bo", a)).sort()).toEqual(["plan", "seeds"]);
    expect(refs(await host.get("bo", c))).toEqual(["plants"]);
  });

  it("makes no loop of two merges that start together", async () => {
    const host = club();
    const a = await host.project("bo", "A", "garden");
    const b = await host.project("bo", "B", "garden");
    const done = await Promise.all([merge(host, "bo", a, b), merge(host, "bo", b, a)]);
    expect(done.map((one) => one.changed).sort()).toEqual([0, 1]);
    expect(await names(host, "bo")).toHaveLength(1);
  });

  it("leaves a project out of itself, and refuses a loop through a third project", async () => {
    const host = club();
    const a = await host.project("bo", "A", "garden");
    const b = await host.project("bo", "B", "garden", [sub(a), note("plan")]);
    expect(refs((await merge(host, "bo", a, b)).project)).toEqual(["plan"]);
    await split(host, "bo", a);
    expect(refs(await host.get("bo", b))).toEqual([a, "plan"]);
    const middle = await host.project("bo", "Middle", "garden", [sub(a)]);
    const top = await host.project("bo", "Top", "garden", [sub(middle)]);
    expect(await refusal(merge(host, "bo", a, top))).toBe('CONFLICT: "A" cannot join "Top": a project between the two makes a loop of projects.');
  });

  it("refuses a merge that takes a project from a reader, or that shows a personal record", async () => {
    const host = club();
    const garden = await host.project("ann", "Beds", "garden");
    const shed = await host.project("ann", "Racks", "shed");
    expect(await refusal(merge(host, "ann", garden, shed))).toBe('CONFLICT: "Beds" cannot join "Racks": a person who reads it does not read the workspace "shed".');
    const mine = await host.project("bo", "Mine", "nook", [note("diary")]);
    const text = await refusal(merge(host, "bo", mine, garden));
    expect(text).toBe('CONFLICT: "Mine" cannot join "Beds": it has a personal record, and other people read the other project.');
  });

  it("hides a joined project, its members and its entries from a person who does not read it", async () => {
    const host = club({ model: OPEN_SHED });
    const beds = await host.project("bo", "Beds", "garden", [note("plan")]);
    const racks = await host.project("bo", "Racks", "shed", [note("tools")]);
    await merge(host, "bo", beds, racks);
    expect(refs(await host.get("bo", racks))).toEqual(["tools", "plan"]);
    const seen = [await host.get("ed", racks), await host.ledger("ed", racks)];
    expect(JSON.stringify(seen)).not.toMatch(new RegExp(`plan|beds|${beds}`, "iu"));
    expect(await refusal(host.get("ed", beds))).toBe(`NOT_FOUND: unknown project "${beds}".`);
    // Di writes Shed and does not read Garden, so the member of the joined project is no member for Di
    expect(await refusal(change(host, "di", "remove", racks, note("plan")))).toMatch(/^NOT_FOUND: /);
  });
});

describe("the ledger", () => {
  it("gives the newest entries first in pages, of one kind when the call names it", async () => {
    const host = club();
    const id = await host.project("bo", "Beds", "garden", [note("plan"), note("seeds")]);
    await change(host, "bo", "add", id, table("plants"));
    const page = (input: object): Promise<LedgerAnswer> => host.call("bo", "projects.ledger", { project: id, ...input });
    const first = await page({ limit: 2 });
    expect([words(first.entries), first.more]).toEqual([["member added Plants", "member added Seeds to buy"], true]);
    const second = await page({ limit: 2, before: first.entries[1]!.id });
    expect([words(second.entries), second.more]).toEqual([["member added Plan of the beds", "project made Beds"], false]);
    expect(words((await page({ kind: "project" })).entries)).toEqual(["project made Beds"]);
    expect(await refusal(page({ before: "nothing" }))).toMatch(/^NOT_FOUND: /);
  });

  it("has one entry for each merge and split, and one for a member that two records had", async () => {
    const host = club();
    const a = await host.project("bo", "A", "garden", [note("plan")]);
    const b = await host.project("bo", "B", "garden", [note("plan")]);
    await merge(host, "bo", a, b);
    await change(host, "bo", "remove", b, note("plan"));
    await split(host, "bo", a);
    expect(words(await host.ledger("bo", b)).slice(0, 3)).toEqual(["merge split A", "member removed Plan of the beds", "merge merged A"]);
    expect(words(await host.ledger("bo", a))).toEqual(["member added Plan of the beds", "project made A"]);
  });
});

describe("the share of a project", () => {
  const input = (project: string, workspace = "shed"): object => ({ project, workspace, access: ["read"], why: "Plan the racks." });

  it("opens the records with no copy, adds only the new ones, and ends", async () => {
    const host = club();
    const id = await host.project("ann", "Beds", "garden", [table("plants"), note("plan")]);
    expect(await host.call<ShareAnswer>("ann", "projects.share", input(id))).toEqual({ project: id, workspace: "shed", changed: 1, refused: [] });
    const shares = await host.call<SharesAnswer>("ann", "projects.shares", { project: id });
    expect(shares).toMatchObject({ home: { id: "garden" }, records: 1, outside: [{ title: "Notes", count: 1 }], writes: true, workspaces: [{ id: "shed", active: 1, waiting: 0, missing: 0 }] });
    expect(shares.targets.map((one) => one.id)).toEqual(["vault"]);
    // Ed reads the table through the grant, so Ed can put it in a project of Shed only when Ed writes there. Di can
    const racks = await host.project("di", "Racks", "shed", [table("plants")]);
    expect(refs(await host.get("ed", racks))).toEqual(["plants"]);
    const events = host.store.events().length;
    expect((await host.call<ShareAnswer>("ann", "projects.share", input(id))).changed).toBe(0);
    expect(host.store.events()).toHaveLength(events);
    await host.call("ann", "projects.unshare", { project: id, workspace: "shed" });
    expect(refs(await host.get("ed", racks))).toEqual([]);
    expect(await refusal(host.call("ann", "projects.unshare", { project: id, workspace: "shed" }))).toBe('NOT_FOUND: this project has no share with "shed".');
  });

  it("refuses the own workspace, a project with no record for a grant, and a person who does not write", async () => {
    const host = club();
    const id = await host.project("ann", "Beds", "garden", [note("plan")]);
    expect(await refusal(host.call("ann", "projects.share", input(id, "garden")))).toMatch(/^CONFLICT: .*owns this project/);
    expect(await refusal(host.call("ann", "projects.share", input(id)))).toMatch(/^CONFLICT: .*no record that a grant can hold/);
    const racks = await host.project("di", "Racks", "shed", [table("racks")]);
    expect(await refusal(host.call("ed", "projects.share", input(racks, "garden")))).toMatch(/^FORBIDDEN: /);
  });
});

describe("the store of a host", () => {
  it("loses no member of adds that start together, and keeps one row for each", async () => {
    const host = club();
    const id = await host.project("bo", "Beds", "garden");
    await Promise.all([change(host, "bo", "add", id, note("plan")), change(host, "ann", "add", id, note("seeds"), note("plan")), change(host, "bo", "add", id, table("plants"))]);
    expect(refs(await host.get("bo", id)).sort()).toEqual(["plan", "plants", "seeds"]);
    const rows = (await host.projects.read()).members.map((row) => membershipOf(row)!);
    expect(rows.map((row) => row.n).sort()).toEqual([0, 1, 2]);
  });

  it("leaves out broken records, and gives the others", async () => {
    const base = memoryProjectsStore();
    const store: ProjectsStore = { ...base, read: async () => { const read = await base.read(); return { ...read, projects: [...read.projects, { id: 7 }, null], members: [...read.members, "row"] }; } };
    const host = club({ projects: store });
    await host.project("bo", "Beds", "garden");
    expect(await names(host, "bo")).toEqual(["Beds"]);
  });

  it("writes nothing when the host cannot give the facts of a member", async () => {
    const base = memoryProjectsStore();
    const workspaces = new WorkspaceEngine({ store: memoryWorkspacesStore(MODEL), callerOf: () => ({ person: "bo" }), proveDecision: () => ({ ok: true }) });
    const facts = (): never => { throw new Error("secret path"); };
    const engine = new ProjectEngine({ workspaces, store: base, kinds: [{ kind: "note", title: "Note", group: "Notes", facts }] });
    const text = await refusal(engine.create({ metadata: {} } as never, { name: "Beds", workspace: "garden", members: [note("plan")] }));
    expect(text).toMatch(/^STORE_FAILED: .*member\.facts/);
    expect(text).not.toContain("secret");
    expect((await base.read()).projects).toEqual([]);
  });

  it("refuses a host that names a kind two times, or that names the kind of the engine", () => {
    const workspaces = new WorkspaceEngine({ store: memoryWorkspacesStore(MODEL), callerOf: () => ({}), proveDecision: () => ({ ok: true }) });
    const kind = { kind: "project", title: "x", group: "x", facts: () => new Map() };
    expect(() => new ProjectEngine({ workspaces, store: memoryProjectsStore(), kinds: [kind] })).toThrow(/two times/);
  });
});
