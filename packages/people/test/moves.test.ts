// The moves of people.projects.*: a member between two projects, a project between two workspaces, the preview and the call that takes a move back.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createPeopleRecordsModule, memoryProjectsStore, memoryWorkspacesStore, type LedgerAnswer, type MoveAnswer, type MovePreview, type MoveUndo, type ProjectsStore, type RecordGrantAnswer, type ShareAnswer } from "../src/index.js";
import type { PendingModel, RecordGrant } from "../src/workspaces/index.js";
import { club, MODEL, note, refs, refusal, sub, table, type Host } from "./host.js";

type Ref = ReturnType<typeof note>;

const moveMember = (host: Host, person: string | undefined, member: Ref, from: string, to: string): Promise<MoveAnswer> => host.call(person, "projects.move-member", { member, from, to });
const move = (host: Host, person: string | undefined, project: string, workspace: string): Promise<MoveAnswer> => host.call(person, "projects.move", { project, workspace });
const preview = (host: Host, person: string | undefined, input: object): Promise<MovePreview> => host.call(person, "projects.preview-move", input);
const undo = (host: Host, person: string, step: MoveUndo | undefined): Promise<MoveAnswer> => host.call(person, step!.procedure.slice("people.".length), step!.input);
const words = (entries: LedgerAnswer["entries"]): string[] => entries.map((entry) => `${entry.kind} ${entry.change} ${entry.text}`);

/** The club where bo also reads Shed, and does not write it. */
const BO_READS_SHED: PendingModel = { ...MODEL, workspaces: MODEL.workspaces.map((one) => (one.id === "shed" ? { ...one, members: [...one.members, { person: "bo", role: "reader" as const }] } : one)) };

/** This function makes a store that counts its commits. */
function counted(): { readonly store: ProjectsStore; readonly commits: () => number } {
  const base = memoryProjectsStore();
  let commits = 0;
  return { store: { ...base, read: () => base.read(), ledger: (ids) => base.ledger(ids), commit: (write) => ((commits += 1), base.commit(write)) }, commits: () => commits };
}

describe("the move of a member between two projects", () => {
  it("leaves the old project and joins the new one in one commit, and its undo takes it back", async () => {
    const { store, commits } = counted();
    const host = club({ projects: store });
    const beds = await host.project("bo", "Beds", "garden", [note("plan"), note("seeds")]);
    const plot = await host.project("bo", "Plot", "garden", [table("plants")]);
    await host.call("bo", "projects.update", { project: beds, main: note("plan") });
    const before = commits();

    const moved = await moveMember(host, "bo", note("plan"), beds, plot);
    expect(commits() - before).toBe(1);
    expect(moved).toMatchObject({ changed: 1, project: { id: plot }, undo: { procedure: "people.projects.move-member", input: { member: note("plan"), from: plot, to: beds } } });
    expect(refs(await host.get("bo", plot))).toEqual(["plants", "plan"]);
    expect(refs(await host.get("bo", beds))).toEqual(["seeds"]);
    expect((await host.get("bo", beds)).main).toBeUndefined();
    expect(words(await host.ledger("bo", beds))[0]).toBe("member removed Plan of the beds");
    expect(words(await host.ledger("bo", plot))[0]).toBe("member added Plan of the beds");

    await undo(host, "bo", moved.undo);
    expect(refs(await host.get("bo", plot))).toEqual(["plants"]);
    expect(refs(await host.get("bo", beds))).toEqual(["seeds", "plan"]);
  });

  it("only leaves the old project when the new one has the member, and its undo adds it again", async () => {
    const host = club();
    const beds = await host.project("bo", "Beds", "garden", [note("plan")]);
    const plot = await host.project("bo", "Plot", "garden", [note("plan")]);
    const moved = await moveMember(host, "bo", note("plan"), beds, plot);
    expect(moved.undo).toEqual({ procedure: "people.projects.add", input: { project: beds, members: [note("plan")] } });
    expect([refs(await host.get("bo", beds)), refs(await host.get("bo", plot))]).toEqual([[], ["plan"]]);
    await undo(host, "bo", moved.undo);
    expect([refs(await host.get("bo", beds)), refs(await host.get("bo", plot))]).toEqual([["plan"], ["plan"]]);
  });

  it("writes nothing for a move into the same project, also through the old id of a merged one", async () => {
    const { store, commits } = counted();
    const host = club({ projects: store });
    const beds = await host.project("bo", "Beds", "garden", [note("plan")]);
    const old = await host.project("bo", "Old", "garden");
    await host.call("bo", "projects.merge", { project: old, into: beds });
    const before = commits();
    expect(await moveMember(host, "bo", note("plan"), beds, old)).toEqual({ project: await host.get("bo", beds), changed: 0 });
    expect(commits()).toBe(before);
  });

  it("refuses each move that a remove or an add refuses, and then the two projects stay as they are", async () => {
    const host = club({ model: BO_READS_SHED });
    const mine = await host.project("bo", "Mine", "nook", [note("diary")]);
    const beds = await host.project("bo", "Beds", "garden", [note("plan"), sub(mine)]);
    const racks = await host.project("ann", "Racks", "shed", [note("tools"), note("keys")]);
    const vault = await host.project("ann", "Safe", "vault", [note("keys")]);
    const plot = await host.project("bo", "Plot", "garden", [sub(beds)]);
    const cases: readonly [string, Promise<unknown>][] = [
      ['CONFLICT: "Diary of bo" cannot join: it is personal, and other people read the workspace "garden".', moveMember(host, "bo", note("diary"), mine, beds)],
      ['FORBIDDEN: you do not write the workspace "shed" of the project.', moveMember(host, "bo", note("plan"), beds, racks)],
      ['FORBIDDEN: you do not write the workspace "shed" of the project.', moveMember(host, "bo", note("tools"), racks, beds)],
      [`NOT_FOUND: unknown project "${vault}".`, moveMember(host, "bo", note("plan"), beds, vault)],
      [`NOT_FOUND: unknown project "${vault}".`, moveMember(host, "bo", note("keys"), vault, beds)],
      ['NOT_FOUND: the project has no note "seeds".', moveMember(host, "bo", note("seeds"), beds, plot)],
      // The person di does not read the keys, so the text is the text of no member
      ['NOT_FOUND: the project has no note "keys".', moveMember(host, "di", note("keys"), racks, racks)],
      ["CONFLICT: a project cannot hold itself: the add makes a loop of projects.", moveMember(host, "bo", sub(beds), plot, beds)],
    ];
    for (const [text, call] of cases) expect(await refusal(call)).toBe(text);
    expect(refs(await host.get("bo", mine))).toEqual(["diary"]);
    expect(refs(await host.get("bo", beds))).toEqual(["plan", mine]);
    expect(refs(await host.get("ann", racks))).toEqual(["tools", "keys"]);
    expect(refs(await host.get("bo", plot))).toEqual([beds]);
  });

  it("previews the people who read the new project and not the member, and a grant takes them off the list", async () => {
    const host = club();
    const beds = await host.project("ann", "Beds", "garden", [table("plants")]);
    const racks = await host.project("ann", "Racks", "shed");
    const input = { member: table("plants"), from: beds, to: racks };
    expect(await preview(host, "ann", input)).toEqual({ changed: 1, gains: [], losses: [], blind: ["di", "ed"] });
    await host.call<RecordGrantAnswer>("ann", "workspaces.share", { record: { kind: "table", id: "plants" }, home: "garden", grantee: "shed", access: ["read"], why: "The racks hold the plants." });
    expect(await preview(host, "ann", input)).toEqual({ changed: 1, gains: [], losses: [], blind: [] });
    expect(refs(await host.get("ann", beds))).toEqual(["plants"]);

    // The person di reads the table through the grant and does not read Garden, so the preview tells nothing of its readers
    await moveMember(host, "ann", table("plants"), beds, racks);
    const shelf = await host.project("di", "Shelf", "shed");
    expect(await preview(host, "di", { member: table("plants"), from: racks, to: shelf })).toEqual({ changed: 1, gains: [], losses: [] });
  });
});

describe("the move of a project to another workspace", () => {
  it("changes who reads the project as the preview tells, and its undo takes it back", async () => {
    const host = club();
    const beds = await host.project("ann", "Beds", "garden", [note("plan")]);
    expect(await preview(host, "ann", { project: beds, workspace: "shed" })).toEqual({ changed: 1, gains: ["di", "ed"], losses: ["bo"] });
    expect((await host.get("bo", beds)).workspace).toBe("garden");

    const moved = await move(host, "ann", beds, "shed");
    expect(moved).toMatchObject({ changed: 1, project: { id: beds, workspace: "shed", by: "ann" }, undo: { procedure: "people.projects.move", input: { project: beds, workspace: "garden" } } });
    expect(await refusal(host.get("bo", beds))).toBe(`NOT_FOUND: unknown project "${beds}".`);
    // The note stays in Garden, so the new readers do not read it
    expect(refs(await host.get("di", beds))).toEqual([]);
    const ledger = await host.ledger("di", beds);
    expect(words(ledger)[0]).toBe("project moved Beds");
    expect(JSON.stringify(ledger)).not.toMatch(/garden/iu);

    await undo(host, "ann", moved.undo);
    expect(refs(await host.get("bo", beds))).toEqual(["plan"]);
    expect(await refusal(host.get("di", beds))).toMatch(/^NOT_FOUND/u);
  });

  it("writes nothing for a move to its own workspace", async () => {
    const { store, commits } = counted();
    const host = club({ projects: store });
    const beds = await host.project("bo", "Beds", "garden");
    expect(await move(host, "bo", beds, "garden")).toEqual({ project: await host.get("bo", beds), changed: 0 });
    expect(await preview(host, "bo", { project: beds, workspace: "garden" })).toEqual({ changed: 0, gains: [], losses: [] });
    expect(commits()).toBe(1);
  });

  it("refuses to hide a project from its maker or from a reader of a joined project, and to show a personal record", async () => {
    const host = club();
    const made = await host.project("bo", "Beds", "garden");
    expect(await refusal(move(host, "ann", made, "shed"))).toBe('CONFLICT: "Beds" cannot move to the workspace "shed": the person who made it does not read that workspace.');
    const mine = await host.project("bo", "Mine", "nook", [note("diary")]);
    const shown = await refusal(move(host, "bo", mine, "garden"));
    expect(shown).toBe('CONFLICT: "Mine" cannot move to the workspace "garden": it has a personal record, and other people read that workspace.');
    const main = await host.project("ann", "Main", "garden");
    await host.call("ann", "projects.merge", { project: await host.project("ann", "Part", "garden"), into: main });
    expect(await refusal(move(host, "ann", main, "vault"))).toBe('CONFLICT: "Main" cannot move to the workspace "vault": a person who reads a project that joined it does not read that workspace.');
    // The preview has the same rules
    expect(await refusal(preview(host, "ann", { project: main, workspace: "vault" }))).toMatch(/^CONFLICT: "Main" cannot move/u);
    for (const [person, id, workspace] of [["bo", made, "garden"], ["bo", mine, "nook"], ["ann", main, "garden"]] as const) expect((await host.get(person, id)).workspace).toBe(workspace);
  });

  it("needs the right to write in the two workspaces: each role, each workspace", async () => {
    const answers = async (model: PendingModel, from: string, to: string): Promise<Record<string, string>> => {
      const out: Record<string, string> = {};
      for (const person of ["ann", "bo", "di", "ed", "gus", undefined]) {
        const host = club({ model });
        const id = await host.project("ann", "Beds", from);
        const text = await refusal(preview(host, person, { project: id, workspace: to }));
        expect(await refusal(move(host, person, id, to)), `${person} ${from} ${to}`).toBe(text);
        out[person ?? "anonymous"] = text.split(":")[0]!;
      }
      return out;
    };
    expect(await answers(MODEL, "garden", "shed")).toEqual({ ann: "no refusal", bo: "NOT_FOUND", di: "NOT_FOUND", ed: "NOT_FOUND", gus: "NOT_FOUND", anonymous: "UNAUTHORIZED" });
    expect(await answers(BO_READS_SHED, "garden", "shed")).toEqual({ ann: "no refusal", bo: "FORBIDDEN", di: "NOT_FOUND", ed: "NOT_FOUND", gus: "NOT_FOUND", anonymous: "UNAUTHORIZED" });
    expect(await answers(BO_READS_SHED, "shed", "garden")).toEqual({ ann: "no refusal", bo: "FORBIDDEN", di: "NOT_FOUND", ed: "FORBIDDEN", gus: "NOT_FOUND", anonymous: "UNAUTHORIZED" });
  });

  it("takes no project into or out of an archived workspace", async () => {
    const host = club();
    const beds = await host.project("ann", "Beds", "garden");
    const racks = await host.project("ann", "Racks", "shed");
    await host.call("ann", "workspaces.archive", { workspace: "shed" });
    expect(await refusal(move(host, "ann", beds, "shed"))).toBe('FORBIDDEN: you do not write the workspace "shed".');
    expect(await refusal(move(host, "ann", racks, "garden"))).toBe('FORBIDDEN: you do not write the workspace "shed" of the project.');
  });
});

describe("the share of a view of a table", () => {
  it("does not open the table as a member of a project, and the whole share does", async () => {
    const share = { record: { kind: "table", id: "plants" }, home: "garden", grantee: "shed", access: ["read"], why: "The names of the plants." };
    for (const [view, seen] of [[{ columns: ["name"] }, []], [undefined, ["plants"]]] as const) {
      const host = club();
      const racks = await host.project("ann", "Racks", "shed", [table("plants")]);
      const { grant, state } = await host.call<RecordGrantAnswer>("ann", "workspaces.share", view === undefined ? share : { ...share, view });
      expect([grant.view, state]).toEqual([view, "active"]);
      expect(refs(await host.get("ed", racks))).toEqual(seen);
    }
  });
});

describe("the call that takes a move back", () => {
  it("is absent for a project move that the rules do not let back", async () => {
    // Bo made the project in Garden, lost Garden and reads Shed. So a move back takes the project from its maker
    const model: PendingModel = { ...BO_READS_SHED, workspaces: BO_READS_SHED.workspaces.map((one) => (one.id === "garden" ? { ...one, members: one.members.filter((member) => member.person !== "bo") } : one)) };
    const projects = memoryProjectsStore();
    const beds = await club({ projects }).project("bo", "Beds", "garden");
    const next = club({ projects, model });
    const moved = await move(next, "ann", beds, "shed");
    expect(moved).toMatchObject({ changed: 1, project: { workspace: "shed" } });
    expect(moved).not.toHaveProperty("undo");
    expect(await refusal(move(next, "ann", beds, "garden"))).toMatch(/the person who made it does not read that workspace/u);
  });

  it("is absent for a member that the rules do not let back", async () => {
    // Bo has a personal note in a project of Nook. Then gus reads Nook, and only bo reads Den
    const den = { id: "den", title: "Den", members: [{ person: "bo", role: "owner" as const }], budget: { share: 0 } };
    const early: PendingModel = { ...MODEL, workspaces: [...MODEL.workspaces, den] };
    const late: PendingModel = { ...early, workspaces: early.workspaces.map((one) => (one.id === "nook" ? { ...one, members: [...one.members, { person: "gus", role: "reader" as const }] } : one)) };
    const projects = memoryProjectsStore();
    const mine = await club({ projects, model: early }).project("bo", "Mine", "nook", [note("diary")]);
    const next = club({ projects, model: late });
    const other = await next.project("bo", "Other", "den");
    const moved = await moveMember(next, "bo", note("diary"), mine, other);
    expect(moved).toMatchObject({ changed: 1 });
    expect(moved).not.toHaveProperty("undo");
    expect(await refusal(moveMember(next, "bo", note("diary"), other, mine))).toMatch(/^CONFLICT: .*it is personal/u);
  });

  it("is absent when only an add into the root can give the member back to a merged project", async () => {
    const host = club();
    const main = await host.project("bo", "Main", "garden");
    const part = await host.project("bo", "Part", "garden", [note("plan")]);
    const other = await host.project("bo", "Other", "garden", [note("plan")]);
    await host.call("bo", "projects.merge", { project: part, into: main });
    const moved = await moveMember(host, "bo", note("plan"), main, other);
    expect(moved).toMatchObject({ changed: 1 });
    expect(moved).not.toHaveProperty("undo");
  });

  it("puts a member back into the merged project that had it, so a split gives it back", async () => {
    const host = club();
    const main = await host.project("bo", "Main", "garden");
    const part = await host.project("bo", "Part", "garden", [note("plan")]);
    const other = await host.project("bo", "Other", "garden");
    await host.call("bo", "projects.merge", { project: part, into: main });
    const moved = await moveMember(host, "bo", note("plan"), main, other);
    expect(moved.undo?.input).toEqual({ member: note("plan"), from: other, to: part });
    await undo(host, "bo", moved.undo);
    expect(refs(await host.get("bo", main))).toEqual(["plan"]);
    await host.call("bo", "projects.split", { project: part });
    expect([refs(await host.get("bo", main)), refs(await host.get("bo", part))]).toEqual([[], ["plan"]]);
  });

  it("does not come from a move that the store did not write", async () => {
    const base = memoryProjectsStore();
    let stale = 0;
    const store: ProjectsStore = { read: () => base.read(), ledger: (ids) => base.ledger(ids), commit: (write) => (stale-- > 0 ? { ok: false, reason: "stale" } : base.commit(write)) };
    const host = club({ projects: store });
    const beds = await host.project("ann", "Beds", "garden", [note("plan")]);
    const plot = await host.project("ann", "Plot", "garden");
    for (const call of [() => move(host, "ann", beds, "shed"), () => moveMember(host, "ann", note("plan"), beds, plot)]) {
      const before = JSON.stringify(await base.read());
      stale = 5;
      expect(await refusal(call())).toMatch(/^VERSION_CONFLICT: /u);
      expect(JSON.stringify(await base.read())).toBe(before);
      // Fewer stale answers than the attempts: the engine reads again, and the move is there one time
      stale = 4;
      expect(await call()).toMatchObject({ changed: 1 });
    }
  });
});

describe("the preview of a move as a tool", () => {
  it("shows its fields at the root of its schema, and refuses a mix of the two moves", async () => {
    const tool = createPeopleRecordsModule({ workspaces: { store: memoryWorkspacesStore(MODEL), callerOf: () => ({}), proveDecision: () => ({ ok: true }) }, projects: { store: memoryProjectsStore(), kinds: [] } }).procedures.find((one) => one.path.at(-1) === "preview-move")!;
    const schema = z.toJSONSchema(tool.input as z.ZodType) as { readonly type?: string; readonly properties?: object };
    expect([schema.type, Object.keys(schema.properties ?? {})]).toEqual(["object", ["project", "workspace", "member", "from", "to"]]);
    const host = club();
    const beds = await host.project("ann", "Beds", "garden", [note("plan")]);
    for (const input of [{}, { project: beds }, { member: note("plan"), from: beds }, { project: beds, workspace: "shed", to: beds }, { member: note("plan"), from: beds, to: beds, workspace: "shed" }]) {
      expect(await refusal(preview(host, "ann", input))).toBe("VALIDATION_ERROR: Give project and workspace, or member, from and to.");
    }
  });
});

describe("the share of a project over a grant of a view", () => {
  it("tells that the record stays closed, and does not make the grant wider", async () => {
    const host = club();
    const beds = await host.project("ann", "Beds", "garden", [table("plants")]);
    const plants = { record: { kind: "table", id: "plants" }, home: "garden", grantee: "vault" };
    const problem = 'the table "plants" of "garden" already has a grant to "vault". Remove it first, then share it again.';
    await host.call("ann", "workspaces.share", { ...plants, access: ["read"], view: { columns: ["name"] }, why: "Only the names." });
    const share = (): Promise<ShareAnswer> => host.call("ann", "projects.share", { project: beds, workspace: "vault", access: ["read"], why: "The racks." });
    const views = async (): Promise<unknown[]> =>
      (await host.call<{ readonly grants: readonly RecordGrant[] }>("ann", "workspaces.grants")).grants.map((grant) => [grant.record.id, grant.view]);

    // A share that adds no grant is refused with the reason
    expect(await refusal(share())).toContain(problem);
    expect(await views()).toEqual([["plants", { columns: ["name"] }]]);
    // A share that adds another grant names the record that stays closed
    await host.call("ann", "projects.add", { project: beds, members: [table("racks")] });
    expect(await share()).toMatchObject({ changed: 1, refused: [{ title: "Plants", problem }] });
    expect(await views()).toEqual([["plants", { columns: ["name"] }], ["racks", undefined]]);
  });
});
