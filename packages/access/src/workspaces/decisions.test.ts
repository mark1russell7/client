// The diff of all decisions: no difference for one engine and one model, and each changed right as one line.
import { describe, expect, it } from "vitest";
import * as entry from "./index.js";
import { decisionCount, decisionDiff, decisionsOf, type DecisionEngine, type RecordGrant, type RecordGrantModel, type WorkspaceModel } from "./index.js";

const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
  ],
  workspaces: [
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "reader" }], budget: { share: 100 } },
    { id: "join", title: "Join", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [{ from: "join", to: "lab", access: ["read"] }],
  labels: { rules: [], fallback: "vault" },
};
const base = decisionsOf(MODEL);

describe("the diff of all decisions", () => {
  it("has each right of each person and workspace, and each move", () => {
    expect(entry.modelProblems(MODEL)).toEqual([]);
    // 2 people and 2 probes on 3 workspaces with 4 rights, 3 workspaces on 3 with 4 rights, and 3 x 3 x 3 moves.
    expect(base.size).toBe(4 * 3 * 4 + 3 * 3 * 4 + 27);
    expect(decisionCount(MODEL)).toBe(base.size);
    expect(base.get("person ben: read in lab")).toBe(true);
    expect(base.get("person ben: write in lab")).toBe(false);
    expect(base.get("workspace join: read in lab")).toBe(true);
    expect(base.get("move as join: lab to join")).toBe(true);
    expect([...base].filter(([words, ok]) => ok && /\((?:nobody|a stranger)\)/.test(words))).toEqual([]);
    expect(decisionDiff(base, decisionsOf(structuredClone(MODEL)))).toEqual([]);
  });

  it("shows a change of one role as the rights that change, and nothing else", () => {
    const member = { ...MODEL, workspaces: MODEL.workspaces.map((space) => (space.id === "lab" ? { ...space, members: [{ person: "ada", role: "owner" as const }, { person: "ben", role: "member" as const }] } : space)) };
    expect(decisionDiff(base, decisionsOf(member))).toEqual([{ decision: "person ben: write in lab", before: false, after: true }]);
  });

  it("shows an engine that gives one right more", () => {
    const loose: DecisionEngine = { ...entry, canIn: (model, right, id, subject) => (right === "share" && subject.user === "ben" && id === "lab") || entry.canIn(model, right, id, subject) };
    expect(decisionDiff(base, decisionsOf(MODEL, loose))).toEqual([{ decision: "person ben: share in lab", before: false, after: true }]);
  });

  it("shows a person that only one side has as absent on the other side", () => {
    const fewer = decisionsOf({ ...MODEL, people: MODEL.people.slice(0, 1), workspaces: MODEL.workspaces.map((space) => ({ ...space, members: space.members.filter((member) => member.person !== "ben") })) });
    const changes = decisionDiff(base, fewer);
    expect(changes).toHaveLength(12);
    expect(changes.every((change) => change.decision.startsWith("person ben: ") && change.after === "absent")).toBe(true);
  });

  it("gives the same decisions with the entry of the package as the engine", () => {
    expect(decisionDiff(base, decisionsOf(MODEL, entry))).toEqual([]);
  });

  it("refuses a model with a problem", () => {
    expect(() => decisionsOf({ ...MODEL, grants: [{ from: "join", to: "nowhere", access: ["read"] }] })).toThrow(/^The model has a problem: .*nowhere/);
  });

  describe("with record grants", () => {
    const at = "2026-12-30T00:00:00Z";
    const grant: RecordGrant = { record: { kind: "table", id: "parts" }, home: "vault", grantee: "lab", access: ["read"], by: "ada", at, approvals: [{ person: "ada", at }] };
    const diff = (...grants: RecordGrant[]) => decisionDiff(base, decisionsOf({ ...MODEL, recordGrants: grants } as RecordGrantModel));

    it("shows each right on a record that an active grant adds, and nothing for the people of its home", () => {
      expect(diff(grant)).toEqual([
        { decision: 'person ben: read on table "parts" of vault', before: "absent", after: true },
        { decision: 'workspace lab: read on table "parts" of vault', before: "absent", after: true },
      ]);
    });

    it("shows nothing for a grant that waits, because it gives no right", () => {
      expect(diff({ ...grant, approvals: [] })).toEqual([]);
    });

    it("shows an active grant with a view, and another view", () => {
      const one = { ...grant, view: { columns: ["name"] } };
      expect(diff(one)).toEqual([{ decision: 'grant to lab: read in the view {"columns":["name"]} of table "parts" of vault', before: "absent", after: true }]);
      const two = { ...grant, view: { columns: ["name", "price"] } };
      expect(decisionDiff(decisionsOf({ ...MODEL, recordGrants: [one] }), decisionsOf({ ...MODEL, recordGrants: [two] }))).toHaveLength(2);
    });

    it("gives a count that is not smaller than the decisions", () => {
      const model: RecordGrantModel = { ...MODEL, recordGrants: [grant, { ...grant, view: { columns: ["name"] } }] };
      expect(decisionCount(model)).toBeGreaterThanOrEqual(decisionsOf(model).size);
      expect(decisionCount(model)).toBeGreaterThan(decisionCount(MODEL));
    });
  });

  it("shows each write that the archive stops", () => {
    const closed = { ...MODEL, workspaces: MODEL.workspaces.map((space) => (space.id === "lab" ? { ...space, archived: { by: "ada", at: "2026-12-30T00:00:00Z" } } : space)) };
    const changes = decisionDiff(base, decisionsOf(closed));
    expect(changes.map((change) => change.decision)).toContain("person ada: write in lab");
    expect(changes.every((change) => change.before === true && change.after === false)).toBe(true);
  });
});
