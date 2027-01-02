// The diff of all decisions: no difference for one engine and one model, and each changed right as one line.
import { describe, expect, it } from "vitest";
import * as entry from "./index.js";
import { decisionCount, decisionDiff, decisionsOf, soundModel, type DecisionEngine, type WorkspaceModel } from "./index.js";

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

  it("does not check a sound model again", () => {
    let reads = 0;
    const { labels } = MODEL;
    const model: WorkspaceModel = {
      ...MODEL,
      // The check of a model reads the labels, and this engine does not
      get labels() {
        reads += 1;
        return labels;
      },
    };
    const engine: DecisionEngine = { ...entry, canIn: () => false, canFlow: (...args) => ({ ...entry.canFlow(MODEL, "lab", "lab", "lab"), via: args[1] }) };
    decisionsOf(model, engine);
    expect(reads).toBeGreaterThan(0);
    expect(soundModel(model).ok).toBe(true);
    reads = 0;
    decisionsOf(model, engine);
    expect(reads).toBe(0);
  });

  it("refuses a model with a problem", () => {
    expect(() => decisionsOf({ ...MODEL, grants: [{ from: "join", to: "nowhere", access: ["read"] }] })).toThrow(/^The model has a problem: .*nowhere/);
  });
});
