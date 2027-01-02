// The archive in the engine: a workspace with the mark takes no write on any path, and each other right stays.
import { describe, expect, it } from "vitest";
import { Access, asAccessList, DEFAULT_RIGHTS } from "../index.js";
import {
  archivedWords,
  canAccess,
  canFlow,
  canIn,
  canWrite,
  explainRight,
  flowPaths,
  isArchived,
  personSubject,
  pickWorkspace,
  reach,
  readable,
  recordAccess,
  recordLists,
  recordScope,
  workspaceAccess,
  workspaceLists,
  workspaceScope,
  workspaceSubject,
  writable,
  type RecordGrant,
  type RecordGrantModel,
} from "./index.js";

const AT = "2026-12-30T00:00:00Z";
const PARTS = { kind: "table", id: "parts" } as const;
const grant: RecordGrant = { record: PARTS, home: "lab", grantee: "shop", access: ["read", "write"], by: "ada", at: AT, approvals: [{ person: "ada", at: AT }] };
const OPEN: RecordGrantModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
  ],
  workspaces: [
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }], budget: { share: 100 } },
    { id: "shop", title: "Shop", members: [{ person: "ben", role: "owner" }], budget: { share: 0 } },
    { id: "rest", title: "Rest", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [{ from: "shop", to: "lab", access: ["read", "write"] }],
  recordGrants: [grant],
  labels: { rules: [], fallback: "rest" },
};
const CLOSED: RecordGrantModel = { ...OPEN, workspaces: OPEN.workspaces.map((space) => (space.id === "lab" ? { ...space, archived: { by: "ada", at: AT } } : space)) };

describe("a workspace in the archive", () => {
  const subjects = [personSubject("ada"), personSubject("ben"), workspaceSubject("lab"), workspaceSubject("shop")];

  it("takes no write of an owner, a member, its own automation or a grant, and keeps each read", () => {
    expect([isArchived(OPEN, "lab"), isArchived(CLOSED, "lab"), isArchived(CLOSED, "nowhere")]).toEqual([false, true, false]);
    for (const subject of subjects) {
      expect(canIn(OPEN, "write", "lab", subject)).toBe(true);
      expect(canIn(CLOSED, "write", "lab", subject)).toBe(false);
      expect(workspaceAccess.can("write", workspaceScope("lab"), subject, workspaceLists(CLOSED))).toBe(false);
      expect(canIn(CLOSED, "read", "lab", subject)).toBe(true);
    }
    for (const person of ["ada", "ben"]) {
      expect(canWrite(CLOSED, person, "lab")).toBe(false);
      expect(writable(CLOSED, person).has("lab")).toBe(false);
      expect(pickWorkspace(CLOSED, person, "lab")).toHaveProperty("problem");
      expect(readable(CLOSED, person)).toEqual(readable(OPEN, person));
    }
    // Another workspace keeps its writes, and an owner still has the other rights: an owner opens the workspace again
    expect(canWrite(CLOSED, "ben", "shop")).toBe(true);
    expect([canIn(CLOSED, "admin", "lab", personSubject("ada")), canIn(CLOSED, "share", "lab", personSubject("ada"))]).toEqual([true, true]);
  });

  it("takes no write of a move, and the reason names the archive", () => {
    for (const from of ["lab", "shop"]) {
      expect(canAccess(OPEN, from, "write", "lab").ok).toBe(true);
      expect(canAccess(CLOSED, from, "write", "lab")).toMatchObject({ ok: false, why: archivedWords("lab") });
      expect(canAccess(CLOSED, from, "read", "lab").ok).toBe(true);
      expect(reach(CLOSED, from).write.has("lab")).toBe(false);
      expect(reach(CLOSED, from).read.has("lab")).toBe(true);
    }
    expect(canAccess(CLOSED, "rest", "write", "lab").why).toBe('"rest" has no grant in "lab".');
    expect(canFlow(CLOSED, "shop", "shop", "lab").ok).toBe(false);
    expect(canFlow(CLOSED, "shop", "lab", "shop").ok).toBe(true);
    expect([flowPaths(OPEN, "shop", "lab").length, flowPaths(CLOSED, "shop", "lab").length]).toEqual([1, 0]);
    expect(explainRight(CLOSED, "ada", "write", "lab")).toMatchObject({ ok: false, why: expect.stringContaining(archivedWords("lab")) });
    expect(explainRight(CLOSED, "ben", "admin", "lab").why).toContain('"admin" is not one of them.');
  });

  it("takes no write on a record, with a record grant and with no record grant", () => {
    for (const record of [PARTS, { kind: "table", id: "other" } as const]) {
      for (const subject of subjects) {
        const can = (model: RecordGrantModel, right: string): boolean => recordAccess.can(right, recordScope("lab", record), subject, recordLists(model));
        expect(can(CLOSED, "write")).toBe(false);
        expect(can(CLOSED, "read")).toBe(can(OPEN, "read"));
      }
    }
    expect(recordAccess.can("write", recordScope("lab", PARTS), workspaceSubject("shop"), recordLists(OPEN))).toBe(true);
  });
});

describe("the rights that a list gives to nobody", () => {
  const access = new Access({ evaluate: () => true });
  const lists = new Map([["board", { owner: "user:ann", access: [{ principal: "user:bo", rights: ["admin"] }, { principal: "signed-in", rights: ["write"], when: { any: true } }], without: ["write"] }]]);

  it("are not in the rights of the owner, of an entry or of a condition", () => {
    const rights = (user: string): string[] => [...access.rightsOn("board", { user }, lists, { op: "write" })].sort();
    expect(rights("ann")).toEqual(DEFAULT_RIGHTS.all.filter((right) => right !== "write").sort());
    expect(rights("bo")).toEqual(["admin", "read", "share"]);
    expect(access.conditionsOn("write", "board", { user: "cy" }, lists)).toEqual([]);
    expect(access.conditionsOn("read", "board", { user: "cy" }, lists)).toHaveLength(1);
  });

  it("stay in a stored list that the package checks", () => {
    expect(asAccessList({ access: [], without: ["write", 7], other: 1 })).toEqual({ access: [], without: ["write"] });
  });
});
