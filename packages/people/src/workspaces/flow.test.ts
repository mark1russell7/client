// The flow gate: each move of data between two workspaces, the join over 3 workspaces, the intersection rule,
// the private link and the rule "a document label can narrow its folder, never widen it". Each test goes over each case of a
// small model, and compares with a table written by hand, not with the rules of access.ts.
import { describe, expect, it } from "vitest";
import { canAccess, canFlow, canRead, canReadDoc, flowPaths, flowTable, linkView, mixedLabels, PRIVATE_ITEM, reach, readable, readersOf } from "./index.js";
import { modelProblems } from "@procedures/access/workspaces";
import type { WorkspaceModel } from "./index.js";

// Three sides a, b and c, the join j over them, and the fallback. The join reads a and b, and reads and writes c.
const MODEL: WorkspaceModel = {
  people: ["ann", "bob", "cat", "jo", "max"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "a", title: "A", members: [{ person: "ann", role: "owner" }, { person: "max", role: "member" }], budget: { share: 20 } },
    { id: "b", title: "B", members: [{ person: "bob", role: "owner" }, { person: "max", role: "reader" }], budget: { share: 20 } },
    { id: "c", title: "C", members: [{ person: "cat", role: "owner" }, { person: "max", role: "member" }], budget: { share: 20 } },
    { id: "j", title: "The join", members: [{ person: "jo", role: "owner" }, { person: "max", role: "member" }], budget: { share: 20 } },
    { id: "unsorted", title: "Unsorted", members: [{ person: "max", role: "owner" }], budget: { share: 20 } },
  ],
  grants: [
    { from: "j", to: "a", access: ["read"], why: "the join reads A" },
    { from: "j", to: "b", access: ["read"], why: "the join reads B" },
    { from: "j", to: "c", access: ["read", "write"], why: "the join feeds C" },
  ],
  labels: { rules: [], fallback: "unsorted" },
};
const SPACES = ["a", "b", "c", "j", "unsorted"] as const;

/** The workspaces of each person, by hand. */
const MEMBERS: Readonly<Record<string, readonly string[]>> = { ann: ["a"], bob: ["b"], cat: ["c"], jo: ["j"], max: ["a", "b", "c", "j", "unsorted"] };
const PEOPLE = [...Object.keys(MEMBERS), "zed", undefined];
const reads = (person: string | undefined, workspace: string): boolean => person !== undefined && (MEMBERS[person] ?? []).includes(workspace);

/** Each move of data that the model allows between two different workspaces, as via:source>target, by hand. */
const MOVES = ["j:a>c", "j:a>j", "j:b>c", "j:b>j", "j:c>j", "j:j>c"];

/** Each non-empty subset of the workspaces. */
function subsets(items: readonly string[]): string[][] {
  return Array.from({ length: 2 ** items.length - 1 }, (_, mask) => items.filter((_, index) => ((mask + 1) >> index) & 1));
}

describe("the flow gate for each pair of workspaces", () => {
  it("has a good model", () => {
    expect(modelProblems(MODEL)).toEqual([]);
  });

  it("moves data between two workspaces only as a workspace whose grants read the source and write the target", () => {
    const moves: string[] = [];
    const inPlace: string[] = [];
    for (const via of SPACES) {
      for (const source of SPACES) {
        for (const target of SPACES) {
          if (!canFlow(MODEL, via, source, target).ok) continue;
          if (source === target) inPlace.push(`${via}:${source}`);
          else moves.push(`${via}:${source}>${target}`);
        }
      }
    }
    expect(moves.sort()).toEqual(MOVES);
    // In one workspace, each workspace moves its own data, and the join also moves the data of C, which it reads and writes.
    expect(inPlace.sort()).toEqual(["a:a", "b:b", "c:c", "j:c", "j:j", "unsorted:unsorted"]);
  });

  it("gives the flow table: each pair with its paths, and nothing moves between the other pairs", () => {
    const table = flowTable(MODEL);
    expect(table).toHaveLength(SPACES.length * (SPACES.length - 1));
    const moving = table.filter((row) => row.paths.length > 0).flatMap((row) => row.paths.map((path) => `${path.via}:${row.source}>${row.target}`));
    expect(moving.sort()).toEqual(MOVES);
    for (const row of table) expect(row.paths).toEqual(flowPaths(MODEL, row.source, row.target));
  });

  it("keeps the two decisions of a move, with the grant of each side", () => {
    const move = canFlow(MODEL, "j", "a", "c");
    expect(move.read.grant).toMatchObject({ from: "j", to: "a" });
    expect(move.write.grant).toMatchObject({ from: "j", to: "c" });
    const back = canFlow(MODEL, "j", "c", "a");
    expect(back.ok).toBe(false);
    expect(back.read.ok).toBe(true);
    expect(back.write.why).toContain("gives read, not write");
    expect(canFlow(MODEL, "nope", "a", "c").read.why).toContain("is not a workspace");
  });

  it("names the people that a move shows new data to (the widening)", () => {
    const widens = Object.fromEntries(flowTable(MODEL).filter((row) => row.paths.length > 0).map((row) => [`${row.source}>${row.target}`, row.widens]));
    expect(widens).toEqual({ "a>c": ["cat"], "a>j": ["jo"], "b>c": ["cat"], "b>j": ["jo"], "c>j": ["jo"], "j>c": ["cat"] });
    for (const row of flowTable(MODEL)) {
      for (const person of row.widens) expect(reads(person, row.target) && !reads(person, row.source)).toBe(true);
    }
  });
});

describe("a join over 3 workspaces", () => {
  const sides = ["a", "b", "c"];

  it("lets each side read only its own records", () => {
    for (const side of sides) {
      expect([...reach(MODEL, side).read]).toEqual([side]);
      for (const other of [...SPACES].filter((id) => id !== side)) expect(canAccess(MODEL, side, "read", other).ok).toBe(false);
    }
  });

  it("lets the join read each side through its grants, and gives no grant back", () => {
    for (const side of sides) {
      const decision = canAccess(MODEL, "j", "read", side);
      expect(decision.ok).toBe(true);
      expect(decision.grant).toMatchObject({ from: "j", to: side });
      expect(canAccess(MODEL, side, "read", "j").ok).toBe(false);
    }
    expect([...reach(MODEL, "j").read].sort()).toEqual(["a", "b", "c", "j"]);
    expect([...reach(MODEL, "j").write].sort()).toEqual(["c", "j"]);
  });

  it("gives a member of the join no read of a side: a grant gives a person no right", () => {
    expect([...readable(MODEL, "jo")]).toEqual(["j"]);
    for (const side of sides) expect(canRead(MODEL, "jo", [side])).toBe(false);
  });
});

describe("the intersection rule for mixed data", () => {
  it("gives the labels of each input once, in order", () => {
    expect(mixedLabels(["b", "a"], ["a"], [])).toEqual(["a", "b"]);
    expect(mixedLabels()).toEqual([]);
  });

  it("gives a record of each set of inputs only to the readers of each input", () => {
    for (const set of subsets(SPACES)) {
      const labels = mixedLabels(...set.map((id) => [id]));
      const want = Object.keys(MEMBERS).filter((person) => set.every((id) => reads(person, id)));
      expect([...readersOf(MODEL, labels)], set.join("+")).toEqual(want);
      for (const person of PEOPLE) expect(canRead(MODEL, person, labels), `${person} reads ${set.join("+")}`).toBe(want.includes(person!));
    }
    expect(readersOf(MODEL, mixedLabels()).size).toBe(0);
  });
});

describe("a link to a thing that the reader cannot read", () => {
  const target = (labels: readonly string[]) => ({ title: "The SECRET title", href: "/a/secret/#S-1", labels });

  it("shows a private item for each target that the reader does not read, with no title and no address", () => {
    for (const set of subsets(SPACES)) {
      for (const person of PEOPLE) {
        const view = linkView(MODEL, person, target(set));
        const visible = set.every((id) => reads(person, id));
        expect(view.private, `${person} and ${set.join("+")}`).toBe(!visible);
        if (!visible) {
          expect(view).toEqual({ private: true, title: PRIVATE_ITEM, href: null });
          expect(JSON.stringify(view).toLowerCase()).not.toContain("secret");
        } else expect(view).toEqual({ private: false, title: "The SECRET title", href: "/a/secret/#S-1" });
      }
    }
    expect(linkView(MODEL, "max", target([])).private).toBe(true);
  });

  it("shows a private item for a target out of the selection of the reader", () => {
    expect(linkView(MODEL, "max", target(["b"]), new Set(["a"])).private).toBe(true);
    expect(linkView(MODEL, "max", target(["a", "b"]), new Set(["a"])).private).toBe(false);
  });
});

describe("a document label can narrow its folder, never widen it", () => {
  it("gives a document to a person only when the person reads its folder and its label, for each pair", () => {
    for (const folder of SPACES) {
      for (const doc of SPACES) {
        for (const person of PEOPLE) {
          const want = reads(person, folder) && reads(person, doc);
          expect(canReadDoc(MODEL, person, folder, doc), `${person}: folder ${folder}, document ${doc}`).toBe(want);
          // Never wider: a person who does not read the folder reads none of its documents, whatever their label.
          if (!reads(person, folder)) expect(canReadDoc(MODEL, person, folder, doc)).toBe(false);
        }
      }
    }
  });

  it("gives a document of a selection only when its label is in the selection", () => {
    for (const folder of SPACES) {
      for (const doc of SPACES) {
        for (const chosen of SPACES) expect(canReadDoc(MODEL, "max", folder, doc, new Set([chosen]))).toBe(doc === chosen);
      }
    }
    expect(canReadDoc(MODEL, "ann", "a", "b", new Set(["b"]))).toBe(false);
  });
});
