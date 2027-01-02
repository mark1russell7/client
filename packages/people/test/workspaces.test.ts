// The procedures people.workspaces.*: proposals and decisions, the archive, the record grants and the grid, on a store of a host.
import { describe, expect, it } from "vitest";
import type { ChangeAnswer, ChangesAnswer, DecisionRequest, ExplainAnswer, RecordGrantAnswer, UsersAnswer, WorkspacesStore } from "../src/index.js";
import { documentAfter, memoryWorkspacesStore } from "../src/index.js";
import { canReadRecord, parseModel, type RolePreview } from "../src/workspaces/index.js";
import { club, MODEL, NOW, refusal, type Host } from "./host.js";

const MAKE = { kind: "make", workspace: "pond", title: "Pond", why: "A place for the fish." };
const JOIN = { kind: "join", workspace: "garden-shed", title: "Garden and shed", sides: ["garden", "shed"], why: "One list of the tools." };
const WATER = { record: { kind: "table", id: "plants" }, home: "garden", grantee: "shed" };

const propose = (host: Host, person: string, input: unknown): Promise<ChangeAnswer> => host.call(person, "workspaces.propose", input);
const approve = (host: Host, change: string, person = "ann"): Promise<ChangeAnswer> => host.call(person, "workspaces.decide", { change, verdict: "approve" });
const storedModel = async (host: Host): Promise<Record<string, unknown>> => (await host.store.read()).model as Record<string, unknown>;

describe("a member change that an owner approves", () => {
  it("clears the priority and the home of the person, and its event has the change of rights of the access package", async () => {
    const model = {
      ...MODEL,
      people: MODEL.people.map((person) => (person.id === "bo" ? { ...person, home: "garden" } : person)),
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "garden" ? { ...workspace, priority: "bo" } : workspace)),
    };
    const host = club({ model });
    const { change } = await propose(host, "ann", { kind: "member", workspace: "garden", person: "bo", role: "none", why: "Bo moves." });
    expect(await approve(host, change.id)).toMatchObject({ applied: true });
    const after = parseModel(await storedModel(host)).model;
    // parseModel gives each optional field, so an absent one is undefined
    expect(after?.workspaces.find((one) => one.id === "garden")).toMatchObject({ id: "garden", priority: undefined });
    expect(after?.people.find((one) => one.id === "bo")?.home).toBeUndefined();
    const event = host.store.events().at(-1);
    expect(event).toMatchObject({
      type: "change.approved",
      rights: { type: "access.member.remove", workspace: "garden", actor: "ann", change: { person: "bo" }, before: { person: "bo", role: "member" }, cleared: ["priority", "home"] },
    });
    expect(event?.rights?.time).toBe(event?.at);
  });

  it("has no change of rights in the event of a rejection, or of a change of a different kind", async () => {
    const host = club();
    const { change } = await propose(host, "ann", { kind: "member", workspace: "garden", person: "gus", role: "reader", why: "He helps." });
    await host.call("ann", "workspaces.decide", { change: change.id, verdict: "reject", why: "Not now." });
    await approve(host, (await propose(host, "bo", MAKE)).change.id);
    for (const event of host.store.events()) expect(event).not.toHaveProperty("rights");
  });
});

describe("a proposal", () => {
  it("waits, and changes no model", async () => {
    const host = club();
    const { change, applied } = await propose(host, "bo", MAKE);
    expect(change).toMatchObject({ kind: "make", workspace: "pond", by: "bo", state: "open" });
    expect(applied).toBe(false);
    expect(await storedModel(host)).toEqual(MODEL);
    expect(host.store.events()).toMatchObject([{ type: "change.proposed", workspace: "pond", actor: "bo", subject: change.id }]);
  });

  it("refuses a caller with no person, a person of no model, a field that the input does not have, and a change that a rule refuses", async () => {
    const host = club();
    expect(await refusal(propose(host, undefined as unknown as string, MAKE))).toMatch(/^UNAUTHORIZED: /);
    expect(await refusal(propose(host, "zoe", MAKE))).toMatch(/^UNAUTHORIZED: /);
    expect(await refusal(propose(host, "bo", { ...MAKE, by: "ann" }))).toMatch(/VALIDATION/);
    expect(await refusal(propose(host, "bo", { ...MAKE, workspace: "garden" }))).toMatch(/^CONFLICT: /);
    expect(host.store.events()).toEqual([]);
  });

  it("gets another id when the host gives the same random part again", async () => {
    const host = club({ workspaces: { random: () => "same", now: () => NOW } });
    const first = await propose(host, "bo", MAKE);
    const second = await propose(host, "bo", { ...MAKE, workspace: "lake" });
    expect(first.change.id).toBe("20261220-090000-same");
    expect(second.change.id).not.toBe(first.change.id);
  });
});

describe("a decision", () => {
  it("writes the model and the decision in one commit", async () => {
    const host = club();
    const { change } = await propose(host, "bo", JOIN);
    const done = await approve(host, change.id);
    expect(done).toMatchObject({ applied: true, change: { state: "approved", decision: { by: "ann", verdict: "approve" } } });
    const { model } = parseModel(await storedModel(host));
    expect(model?.workspaces.map((one) => one.id)).toContain("garden-shed");
    expect(model?.pending?.map((grant) => [grant.from, grant.to])).toEqual([["garden-shed", "garden"], ["garden-shed", "shed"]]);
    expect(host.store.events().map((event) => event.type)).toEqual(["change.proposed", "change.approved"]);
  });

  it("keeps each field of the stored model that this package does not know", async () => {
    const model = { ...MODEL, theme: { color: "green" }, workspaces: MODEL.workspaces.map((one) => ({ ...one, icon: `${one.id}.svg` })) };
    const host = club({ model });
    const { change } = await propose(host, "bo", MAKE);
    await approve(host, change.id);
    const after = await storedModel(host);
    expect(after["theme"]).toEqual({ color: "green" });
    expect(after["workspaces"]).toEqual([...model.workspaces, expect.objectContaining({ id: "pond" })]);
  });

  it("belongs to the person who decides, and a hidden change is no change", async () => {
    const host = club();
    const { change } = await propose(host, "bo", MAKE);
    expect(await refusal(approve(host, change.id, "bo"))).toMatch(/^FORBIDDEN: /);
    expect(await refusal(approve(host, change.id, "ed"))).toBe(`NOT_FOUND: unknown change "${change.id}".`);
    expect(await refusal(approve(host, "20260101-000000-x"))).toMatch(/^NOT_FOUND: /);
    const other = club({ workspaces: { isDecider: (_model, person) => person === "di" } });
    const { change: second } = await propose(other, "bo", MAKE);
    expect((await approve(other, second.id, "di")).applied).toBe(true);
  });

  it("needs a good proof of the host, for the stored change", async () => {
    const asked: DecisionRequest[] = [];
    const host = club({ workspaces: { proveDecision: (request) => (asked.push(request), request.proof === "key" ? { ok: true, record: "signed" } : { ok: false, problem: "Show your key." }) } });
    const { change } = await propose(host, "bo", MAKE);
    expect(await refusal(approve(host, change.id))).toBe("FORBIDDEN: Show your key.");
    expect(await storedModel(host)).toEqual(MODEL);
    await host.call("ann", "workspaces.decide", { change: change.id, verdict: "approve", proof: "key" });
    expect(asked.map(({ person, verdict, change: one, proof }) => [person, verdict, one.workspace, proof])).toEqual([["ann", "approve", "pond", undefined], ["ann", "approve", "pond", "key"]]);
  });

  it("needs a reason for a reject, and a reject changes no model", async () => {
    const host = club();
    const { change } = await propose(host, "bo", MAKE);
    expect(await refusal(host.call("ann", "workspaces.decide", { change: change.id, verdict: "reject" }))).toBe("CONFLICT: tell why you reject, in one line.");
    const done = await host.call<ChangeAnswer>("ann", "workspaces.decide", { change: change.id, verdict: "reject", why: "No water." });
    expect(done).toMatchObject({ applied: false, change: { state: "rejected", decision: { why: "No water." } } });
    expect(await storedModel(host)).toEqual(MODEL);
    expect(await refusal(approve(host, change.id))).toMatch(/^CONFLICT: /);
  });

  it("writes both changes of two approvals that start together, with one proof for each", async () => {
    let proofs = 0;
    const host = club({ workspaces: { proveDecision: () => ({ ok: true, record: (proofs += 1) }) } });
    const pond = await propose(host, "bo", MAKE);
    const lake = await propose(host, "bo", { ...MAKE, workspace: "lake", title: "Lake" });
    await Promise.all([approve(host, pond.change.id), approve(host, lake.change.id)]);
    expect(parseModel(await storedModel(host)).model?.workspaces.map((one) => one.id)).toEqual(expect.arrayContaining(["pond", "lake"]));
    expect(proofs).toBe(2);
  });

  it("proves again when the change is different after a stale commit", async () => {
    const base = memoryWorkspacesStore(MODEL);
    let edited = false;
    const store: WorkspacesStore = {
      read: () => base.read(),
      commit: async (write) => {
        if (write.model === undefined || edited) return base.commit(write);
        // Another writer changes the title of the proposal between the read and the commit
        edited = true;
        const snapshot = await base.read();
        await base.commit({ expected: snapshot.version, change: { ...(snapshot.changes[0] as ChangeAnswer["change"]), title: "Big pond" }, event: write.event });
        return base.commit(write);
      },
    };
    const titles: (string | undefined)[] = [];
    const host = club({ workspaces: { store, proveDecision: ({ change }) => (titles.push(change.title), { ok: true }) } });
    const { change } = await propose(host, "bo", MAKE);
    await approve(host, change.id);
    expect(titles).toEqual(["Pond", "Big pond"]);
  });

  it("keeps the change open when the commit fails, and tells no text of the store", async () => {
    const base = memoryWorkspacesStore(MODEL);
    let broken = false;
    const store: WorkspacesStore = {
      read: () => base.read(),
      commit: (write) => {
        if (broken) throw new Error("disk /private/club.db is full");
        return base.commit(write);
      },
    };
    const host = club({ workspaces: { store } });
    const { change } = await propose(host, "bo", MAKE);
    broken = true;
    const text = await refusal(approve(host, change.id));
    expect(text).toMatch(/^STORE_FAILED: /);
    expect(text).not.toContain("private");
    broken = false;
    expect((await host.call<ChangesAnswer>("ann", "workspaces.changes")).changes).toMatchObject([{ id: change.id, state: "open" }]);
    expect((await approve(host, change.id)).applied).toBe(true);
  });

  it("stops after some attempts when other writes always come first", async () => {
    let commits = 0;
    const store: WorkspacesStore = { read: () => ({ version: "1", model: MODEL, changes: [] }), commit: () => ((commits += 1), { ok: false, reason: "stale" }) };
    expect(await refusal(propose(club({ workspaces: { store } }), "bo", MAKE))).toMatch(/^VERSION_CONFLICT: /);
    expect(commits).toBe(5);
  });

  it("refuses the removal of a workspace that the host places a thing in, and keeps the id of a removed one", async () => {
    let placed: Record<string, string> = {};
    const attic = { id: "attic", title: "Attic", members: [{ person: "ann", role: "owner" as const }], budget: { share: 0 } };
    const host = club({ model: { ...MODEL, workspaces: [...MODEL.workspaces, attic] }, workspaces: { placed: () => placed } });
    const { change } = await propose(host, "ann", { kind: "remove", workspace: "attic", why: "It is empty." });
    placed = { "water-timer": "attic" };
    expect(await refusal(approve(host, change.id))).toMatch(/^CONFLICT: .*water-timer/);
    placed = {};
    await approve(host, change.id);
    expect((await host.call<ChangesAnswer>("ann", "workspaces.changes")).removed).toEqual(["attic"]);
    expect(await storedModel(host)).not.toHaveProperty("placed");
  });
});

describe("the list of the changes", () => {
  it("gives each person the own changes and the changes of the own workspaces, the newest first", async () => {
    const host = club();
    const pond = (await propose(host, "bo", MAKE)).change.id;
    const guest = (await propose(host, "ann", { kind: "member", workspace: "garden", person: "gus", role: "reader", why: "He helps." })).change.id;
    const list = async (person: string): Promise<string[]> => (await host.call<ChangesAnswer>(person, "workspaces.changes")).changes.map((one) => one.id);
    expect(await list("ann")).toEqual([guest, pond]);
    expect(await list("bo")).toEqual([guest, pond]);
    expect(await list("gus")).toEqual([guest]);
    expect(await list("ed")).toEqual([]);
  });

  it("hides a parent that the reader does not read", async () => {
    const host = club();
    const { change } = await propose(host, "ann", { kind: "make", workspace: "shelf", title: "Shelf", parent: "vault", why: "For the keys." });
    expect(change.parent).toBe("vault");
    const { change: member } = await propose(host, "ann", { kind: "member", workspace: "garden", person: "gus", role: "reader", why: "He helps." });
    const seen = await host.call<ChangesAnswer>("gus", "workspaces.changes");
    expect(seen.changes.map((one) => one.id)).toEqual([member.id]);
    expect(seen.decider).toBe(false);
  });

  it("leaves out a stored value that is not a change", async () => {
    const store: WorkspacesStore = { read: () => ({ version: "1", model: MODEL, changes: [{ id: "x" }, null, { id: "20261220-090000-a", kind: "make", workspace: "pond", title: "Pond", by: "bo", at: "2026-12-20T09:00:00Z", why: "Fish." }] }), commit: () => ({ ok: false, reason: "stale" }) };
    const { changes } = await club({ workspaces: { store } }).call<ChangesAnswer>("ann", "workspaces.changes");
    expect(changes.map((one) => one.workspace)).toEqual(["pond"]);
  });
});

describe("a store with no good model", () => {
  it("gives BAD_STORE, and names no value of it", async () => {
    const host = club({ model: { people: "secret" } });
    const text = await refusal(host.call("ann", "workspaces.users"));
    expect(text).toMatch(/^BAD_STORE: /);
    expect(text).not.toContain("secret");
  });
});

describe("the stored model after a change", () => {
  it("adds no empty list to a model that omits them, and keeps the empty lists of a model that has them", () => {
    const { grants: _grants, labels: _labels, ...rest } = MODEL;
    const change = { id: "20261220-090000-a", ...MAKE, kind: "make" as const, by: "ann", at: "2026-12-20T09:00:00Z" };
    expect(Object.keys(documentAfter({ ...rest, labels: { fallback: "vault" } }, change)).sort()).toEqual(["labels", "people", "workspaces"]);
    expect(documentAfter({ ...rest, labels: { fallback: "vault" } }, change)["labels"]).toEqual({ fallback: "vault" });
    expect(documentAfter({ ...rest, grants: [], pending: [], labels: { fallback: "vault", rules: [] } }, change)).toMatchObject({ grants: [], pending: [], labels: { rules: [] } });
  });
});

describe("the archive", () => {
  it("closes a workspace to writes and opens it again, and only an owner does it", async () => {
    const host = club({ model: { ...MODEL, workspaces: MODEL.workspaces.map((one) => ({ ...one, icon: "leaf" })) } });
    expect(await refusal(host.call("bo", "workspaces.archive", { workspace: "garden" }))).toMatch(/^CONFLICT: /);
    expect(await host.call("ann", "workspaces.archive", { workspace: "garden" })).toMatchObject({ workspace: "garden", archived: true });
    expect(await refusal(host.project("bo", "Beds", "garden"))).toMatch(/^FORBIDDEN: /);
    await host.call("ann", "workspaces.unarchive", { workspace: "garden" });
    expect(await host.project("bo", "Beds", "garden")).toMatch(/^2026/);
    const garden = ((await storedModel(host))["workspaces"] as Record<string, unknown>[]).find((one) => one["id"] === "garden");
    expect(garden).toHaveProperty("icon", "leaf");
    expect(garden).not.toHaveProperty("archived");
    expect(host.store.events().map((event) => event.type)).toEqual(["workspace.archived", "workspace.unarchived"]);
  });
});

describe("a record grant", () => {
  it("waits for each owner of the home, opens the record, and ends", async () => {
    const host = club();
    const share = await host.call<RecordGrantAnswer>("bo", "workspaces.share", { ...WATER, access: ["read"], why: "The shed plans the racks." });
    expect(share.state).toBe("waiting");
    const reads = async (person: string): Promise<boolean> => canReadRecord(parseModel(await storedModel(host)).model!, person, "garden", { kind: "table", id: "plants" });
    expect(await reads("ed")).toBe(false);
    expect(await host.call("ed", "workspaces.grants")).toEqual({ grants: [] });
    expect((await host.call<RecordGrantAnswer>("ann", "workspaces.approve", WATER)).state).toBe("active");
    expect(await reads("ed")).toBe(true);
    expect(await host.call("ed", "workspaces.grants")).toMatchObject({ grants: [{ grantee: "shed", state: "active" }] });
    expect((await host.call<RecordGrantAnswer>("ann", "workspaces.unshare", WATER)).state).toBe("removed");
    expect(await reads("ed")).toBe(false);
  });

  it("tells a person of neither side nothing", async () => {
    const host = club();
    const nothing = 'NOT_FOUND: "garden" is not a workspace that you read.';
    expect(await refusal(host.call("gus", "workspaces.approve", WATER))).toBe(nothing);
    await host.call("ann", "workspaces.share", { ...WATER, access: ["read"], why: "Racks." });
    expect(await refusal(host.call("gus", "workspaces.approve", WATER))).toBe(nothing);
  });
});

describe("the grid", () => {
  it("gives the whole model to the person who decides, and the cut to each other person", async () => {
    const host = club();
    const all = await host.call<UsersAnswer>("ann", "workspaces.users");
    expect(JSON.stringify(all)).toContain("nook");
    const cut = JSON.stringify(await host.call<UsersAnswer>("ed", "workspaces.users"));
    expect(cut).toContain("shed");
    for (const hidden of ["nook", "vault", "garden", '"bo"', '"gus"']) expect(cut).not.toContain(hidden);
  });

  it("previews a role with no write, and names nothing out of the cut", async () => {
    const host = club();
    const preview = await host.call<RolePreview>("di", "workspaces.preview", { workspace: "shed", person: "gus", role: "reader" });
    expect(preview).toMatchObject({ ok: true, before: "none", after: "reader", gains: [{ workspace: "shed", access: "read" }], losses: [] });
    expect(preview.readersAfter).toEqual(["ann", "di", "ed", "gus"]);
    expect(JSON.stringify(preview)).not.toMatch(/"(?:bo|nook|vault|garden)\\?"/);
    // A member who is not an owner changes no role
    expect(await host.call<RolePreview>("bo", "workspaces.preview", { workspace: "garden", person: "gus", role: "reader" })).toMatchObject({ ok: false, gains: [] });
    expect(await refusal(host.call("bo", "workspaces.preview", { workspace: "vault", person: "gus", role: "reader" }))).toBe('NOT_FOUND: "vault" is not a workspace that you read.');
    expect(host.store.events()).toEqual([]);
  });

  it("explains a person or a record, not both, and not a hidden one", async () => {
    const host = club();
    expect(await host.call<ExplainAnswer>("ed", "workspaces.explain", { person: "di" })).toMatchObject({ kind: "person" });
    expect(await host.call<ExplainAnswer>("ed", "workspaces.explain", { labels: ["shed"] })).toMatchObject({ kind: "record" });
    expect(await refusal(host.call("ed", "workspaces.explain", { person: "bo" }))).toMatch(/^NOT_FOUND: /);
    expect(await refusal(host.call("ed", "workspaces.explain", { labels: ["garden"] }))).toMatch(/^NOT_FOUND: /);
    expect(await refusal(host.call("ed", "workspaces.explain"))).toMatch(/^VALIDATION_ERROR: /);
    expect(await refusal(host.call("ed", "workspaces.explain", { person: "ed", labels: ["shed"] }))).toMatch(/^VALIDATION_ERROR: /);
  });
});
