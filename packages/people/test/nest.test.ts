// The decisions of people.workspaces.*: the nest of a join, the agent of an act, the role of before and the change that a proposal reverts.
import { describe, expect, it } from "vitest";
import type { ChangeAnswer, ChangesAnswer, DecisionProof, DecisionRequest } from "../src/index.js";
import { joinTree } from "@procedures/access/workspaces";
import { parseModel, type PendingModel } from "../src/workspaces/index.js";
import { club, MODEL, NOW, refusal, type Host } from "./host.js";

const AT = new Date(NOW).toISOString();
/** The club with the join `porter`: it reads Shed and writes Garden. Di owns Shed too, so a nest also needs di. */
const NARROW: PendingModel = {
  ...MODEL,
  workspaces: [...MODEL.workspaces, { id: "porter", title: "Porter", members: [{ person: "ann", role: "owner" }], budget: { share: 0 } }],
  grants: [
    { from: "porter", to: "shed", access: ["read"], why: "a", approvals: [{ person: "ann", at: AT }, { person: "di", at: AT }] },
    { from: "porter", to: "garden", access: ["write"], why: "b", approvals: [{ person: "ann", at: AT }] },
  ],
};
const NEST = { child: "porter", parent: "atlas", title: "Atlas", why: "The full join.", proof: "key" };
const BY_DI: DecisionProof = { ok: true, approvals: [{ person: "di", at: AT }] };

/** This function makes the club with a proof, and keeps each request for a proof. */
function host(proof: DecisionProof, model: unknown = NARROW, more: Parameters<typeof club>[0] = {}): Host & { readonly asked: DecisionRequest[] } {
  const asked: DecisionRequest[] = [];
  return Object.assign(club({ model, ...more, workspaces: { ...more.workspaces, proveDecision: (request) => (asked.push(request), proof) } }), { asked });
}
const nest = (one: Host, person: string | undefined, change: object = {}): Promise<ChangeAnswer> => one.call(person, "workspaces.nest", { ...NEST, ...change });

describe("the nest of a narrow join", () => {
  it("writes the full join, the parent and the approved change in one commit, and keeps each stored field", async () => {
    const one = host(BY_DI, { ...NARROW, note: "keep", workspaces: NARROW.workspaces.map((space) => ({ ...space, color: "green" })) });
    const answer = await nest(one, "ann");
    expect(answer).toMatchObject({ applied: true, change: { kind: "join", workspace: "atlas", child: "porter", sides: ["garden", "shed"], state: "approved", decision: { verdict: "approve", by: "ann" } } });
    expect(one.asked).toHaveLength(1);
    expect(one.asked[0]).toMatchObject({ person: "ann", verdict: "approve", proof: "key", change: { kind: "join", workspace: "atlas", child: "porter" } });

    const { model, changes } = await one.store.read();
    expect(changes).toHaveLength(1);
    expect(model).toMatchObject({ note: "keep" });
    const parsed = parseModel(model);
    expect(parsed.problems).toEqual([]);
    expect(joinTree(parsed.model!).map((node) => [node.id, node.parent, node.full])).toEqual([["atlas", undefined, true], ["porter", "atlas", false]]);
    expect((model as { readonly workspaces: readonly object[] }).workspaces.filter((space) => "color" in space)).toHaveLength(5);
  });

  it("is refused without a decider, an owner of each side, each approval or a proof, and writes nothing", async () => {
    const reads = async (one: Host): Promise<string> => JSON.stringify(await one.store.read());
    const cases: readonly (readonly [name: string, one: Host, person: string | undefined, answer: string | RegExp])[] = [
      ["no person", host(BY_DI), undefined, /^UNAUTHORIZED: /u],
      ["no decider", host(BY_DI), "di", "FORBIDDEN: You do not decide the changes of the workspaces."],
      ["no owner of a side", host(BY_DI, NARROW, { workspaces: { isDecider: () => true } }), "di", "FORBIDDEN: You are not an owner of each side: garden, shed."],
      ["no approval of di", host({ ok: true }), "ann", 'CONFLICT: the nest needs the approval of "di" for "shed".'],
      ["a bad time of an approval", host({ ok: true, approvals: [{ person: "di", at: "yesterday" }] }), "ann", 'CONFLICT: the approval of "di" needs "at" as an ISO time in UTC.'],
      ["an approval of a stranger", host({ ok: true, approvals: [{ person: "gus", at: AT }] }), "ann", 'CONFLICT: "gus" is not an owner of a side, so the approval does not count.'],
      ["a bad proof", host({ ok: false, problem: "Touch the key." }), "ann", "FORBIDDEN: Touch the key."],
    ];
    for (const [name, one, person, answer] of cases) {
      const before = await reads(one);
      const text = await refusal(nest(one, person));
      if (typeof answer === "string") expect(text, name).toBe(answer);
      else expect(text, name).toMatch(answer);
      expect(await reads(one), name).toBe(before);
    }
    expect(await refusal(nest(host(BY_DI), "ann", { child: "nothing" }))).toBe('NOT_FOUND: "nothing" is not a workspace that you read.');
    expect(await refusal(nest(host(BY_DI), "ann", { child: "garden" }))).toBe('CONFLICT: "garden" is not a join.');
  });

  it("asks for one proof when the first commit is stale", async () => {
    const base = host(BY_DI);
    let stale = 1;
    const store = { read: () => base.store.read(), commit: (write: Parameters<typeof base.store.commit>[0]) => (stale-- > 0 ? { ok: false as const, reason: "stale" as const } : base.store.commit(write)) };
    const one = host(BY_DI, NARROW, { workspaces: { store } });
    expect(await nest(one, "ann")).toMatchObject({ applied: true });
    expect(one.asked).toHaveLength(1);
  });
});

describe("the record of a decision", () => {
  const demote = { kind: "member", workspace: "garden", person: "bo", role: "reader", why: "Only the plan." };

  it("has the role of before, and the grant and the agent that the host proved", async () => {
    const under = { grant: "g1", agent: "helper", session: "s1" };
    const one = host({ ok: true, under }, MODEL);
    const { change } = await one.call<ChangeAnswer>("ann", "workspaces.propose", demote);
    const answer = await one.call<ChangeAnswer>("ann", "workspaces.decide", { change: change.id, verdict: "approve" });
    expect(answer.change.decision).toMatchObject({ by: "ann", under, before: "member" });
    // The parser takes the record of the store again
    expect((await one.call<ChangesAnswer>("ann", "workspaces.changes")).changes[0]?.decision).toEqual(answer.change.decision);

    const add = await one.call<ChangeAnswer>("ann", "workspaces.propose", { ...demote, person: "gus" });
    expect((await one.call<ChangeAnswer>("ann", "workspaces.decide", { change: add.change.id, verdict: "approve" })).change.decision?.before).toBe("none");
  });

  it("names the change that a proposal reverts, only when that one is approved and the caller sees it", async () => {
    const one = host({ ok: true }, MODEL);
    const { change } = await one.call<ChangeAnswer>("ann", "workspaces.propose", demote);
    const back = (person: string, reverts: string): Promise<ChangeAnswer> => one.call(person, "workspaces.propose", { ...demote, role: "member", reverts });
    expect(await refusal(back("ann", change.id))).toBe(`CONFLICT: the change "${change.id}" is not approved, so nothing reverts it.`);
    await one.call("ann", "workspaces.decide", { change: change.id, verdict: "approve" });
    const hidden = await refusal(back("di", change.id));
    expect(hidden).toBe(`NOT_FOUND: unknown change "${change.id}".`);
    expect((await back("ann", change.id)).change.reverts).toBe(change.id);
    // Each other change does not take the act back: another role, person, workspace or kind
    for (const other of [{ role: "owner" }, { person: "gus" }, { workspace: "shed" }, { kind: "make", workspace: "lab", title: "Lab", person: undefined, role: undefined }]) {
      expect(await refusal(one.call("ann", "workspaces.propose", { ...demote, role: "member", reverts: change.id, ...other }))).toBe(`CONFLICT: this change does not take the change "${change.id}" back.`);
    }
  });

  it("takes a new workspace back with its removal only", async () => {
    const one = host({ ok: true }, MODEL);
    const { change } = await one.call<ChangeAnswer>("ann", "workspaces.propose", { kind: "make", workspace: "lab", title: "Lab", why: "A place for tests." });
    await one.call("ann", "workspaces.decide", { change: change.id, verdict: "approve" });
    const back = (workspace: string): Promise<ChangeAnswer> => one.call("ann", "workspaces.propose", { kind: "remove", workspace, why: "A mistake.", reverts: change.id });
    expect(await refusal(back("nook"))).toBe(`CONFLICT: this change does not take the change "${change.id}" back.`);
    expect((await back("lab")).change).toMatchObject({ kind: "remove", workspace: "lab", reverts: change.id });
  });
});
