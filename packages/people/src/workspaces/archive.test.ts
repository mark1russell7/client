// The archive and the export of a workspace: the write rule of an archived workspace, who archives, and the file format. The people and the workspaces are made up.
import { describe, expect, it } from "vitest";
import * as ws from "./index.js";

const AT = "2026-12-22T10:00:00Z";
const share = { share: 0 };
const MODEL: ws.WorkspaceModel = {
  people: [
    { id: "ann", title: "Ann", identities: ["ann"] },
    { id: "bo", title: "Bo", identities: ["bo"], home: "shop" },
  ],
  workspaces: [
    { id: "ann", title: "Ann", members: [{ person: "ann", role: "owner" }], budget: share },
    { id: "tech", title: "Technical", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }], budget: share },
    { id: "shop", title: "Shop", members: [{ person: "bo", role: "owner" }, { person: "ann", role: "member" }], budget: share },
    { id: "tools", title: "Tools", members: [{ person: "ann", role: "owner" }], budget: share, everywhere: true },
    { id: "rest", title: "Rest", members: [{ person: "ann", role: "owner" }], budget: { share: 100 } },
  ],
  grants: [{ from: "shop", to: "tech", access: ["read", "write"], why: "A feed." }],
  labels: { rules: [], fallback: "rest" },
};
const ask = (workspace: string, by = "ann"): ws.ArchiveRequest => ({ workspace, by, at: AT });

/** This function gives the model after the archive of Technical. */
function archived(): ws.WorkspaceModel {
  const result = ws.archiveWorkspace(MODEL, ask("tech"));
  if (!result.ok) throw new Error(result.problem);
  return { ...MODEL, workspaces: result.workspaces };
}

describe("an archived workspace", () => {
  it("takes no write of a person, of its own automation, of a grant or of a flow, and keeps each read", () => {
    const model = archived();
    for (const person of ["ann", "bo"]) {
      expect(ws.canWrite(MODEL, person, "tech")).toBe(true);
      expect(ws.canWrite(model, person, "tech")).toBe(false);
      expect(ws.canWriteDoc(model, person, "tech", "tech")).toBe(false);
      expect(ws.canWriteDoc(model, person, "shop", "tech")).toBe(false);
      expect(ws.canWriteDoc(model, person, "tech", "shop")).toBe(false);
      expect(ws.writable(model, person).has("tech")).toBe(false);
      expect(ws.writeChoices(model, person, "tech").choices).not.toContain("tech");
      expect(ws.pickWorkspace(model, person, "tech")).toHaveProperty("problem");
      expect(ws.canRead(model, person, ["tech"])).toBe(true);
      expect(ws.memberships(model, person)).toEqual(ws.memberships(MODEL, person));
      expect(ws.readable(model, person)).toEqual(ws.readable(MODEL, person));
      expect(ws.canWrite(model, person, "shop")).toBe(ws.canWrite(MODEL, person, "shop"));
    }
    for (const from of ["tech", "shop"]) {
      expect(ws.canAccess(MODEL, from, "write", "tech").ok).toBe(true);
      expect(ws.canAccess(model, from, "write", "tech")).toMatchObject({ ok: false, why: ws.archivedWords("tech") });
      expect(ws.canAccess(model, from, "read", "tech").ok).toBe(true);
      expect([...ws.reach(model, from).write]).not.toContain("tech");
      expect([...ws.reach(model, from).read]).toContain("tech");
      expect(ws.canFlow(model, from, "shop", "tech").ok).toBe(false);
    }
    expect(ws.flowPaths(MODEL, "shop", "tech")).toHaveLength(1);
    expect(ws.flowPaths(model, "shop", "tech")).toEqual([]);
    expect(ws.flowTable(model).find((row) => row.source === "shop" && row.target === "tech")?.paths).toEqual([]);
    // Data still moves out of the archive.
    expect(ws.canFlow(model, "shop", "tech", "shop").ok).toBe(true);
  });

  it("takes no write through a record grant and no new share, and a grant keeps its read", () => {
    const grant: ws.RecordGrant = { record: { kind: "table", id: "parts" }, home: "tech", grantee: "shop", access: ["read", "write"], by: "ann", at: AT, approvals: [{ person: "ann", at: AT }] };
    const open: ws.RecordGrantModel = { ...MODEL, recordGrants: [grant] };
    const closed: ws.RecordGrantModel = { ...archived(), recordGrants: [grant] };
    expect(ws.canAccessRecord(open, "shop", "write", "tech", grant.record)).toBe(true);
    expect(ws.canAccessRecord(closed, "shop", "write", "tech", grant.record)).toBe(false);
    expect(ws.canAccessRecord(closed, "shop", "read", "tech", grant.record)).toBe(true);
    expect(ws.canWriteRecord(closed, "ann", "tech", grant.record)).toBe(false);
    expect(ws.addRecordGrant(closed, { record: { kind: "table", id: "tools" }, home: "tech", grantee: "shop", access: ["read"], why: "A share.", by: "ann", at: AT })).toEqual({ ok: false, problem: ws.archivedWords("tech") });
  });

  it("opens again with the same rights as before", () => {
    const result = ws.unarchiveWorkspace(archived(), ask("tech"));
    expect(result).toEqual({ ok: true, workspaces: MODEL.workspaces });
  });

  it("comes only from an owner, and a workspace that takes new records by a rule stays open", () => {
    const problem = (model: ws.WorkspaceModel, request: ws.ArchiveRequest): string => {
      const result = ws.archiveWorkspace(model, request);
      return result.ok ? "" : result.problem;
    };
    expect(problem(MODEL, ask("tech", "bo"))).toContain('"bo" is not an owner of "tech"');
    expect(problem(MODEL, ask("none"))).toContain('"ann" is not an owner of "none"');
    expect(problem(MODEL, ask("rest"))).toContain("fallback");
    expect(problem(MODEL, ask("ann"))).toContain("new records of a person");
    expect(problem(MODEL, ask("shop", "bo"))).toContain("new records of a person");
    expect(problem(MODEL, ask("tools"))).toContain("each selection");
    expect(problem(archived(), ask("tech"))).toContain("already in the archive");
    expect(ws.unarchiveWorkspace(archived(), ask("tech", "bo"))).toMatchObject({ ok: false });
    expect(ws.unarchiveWorkspace(MODEL, ask("tech"))).toEqual({ ok: false, problem: '"tech" is not in the archive.' });
  });

  it("keeps its mark in the parsed model, and a bad mark is a problem", () => {
    expect(ws.parseModel(JSON.parse(JSON.stringify(archived()))).model?.workspaces.find((space) => space.id === "tech")?.archived).toEqual({ by: "ann", at: AT });
    const bad = { ...MODEL, workspaces: MODEL.workspaces.map((space) => (space.id === "tech" ? { ...space, archived: true } : space)) };
    expect(ws.parseModel(bad).problems).toEqual(['workspace "tech" archived: give "by" as a text and "at" as an ISO time in UTC, or remove the field.']);
  });
});

describe("the export file", () => {
  const header: ws.ExportHeader = { line: "workspace", format: ws.EXPORT_FORMAT, workspace: MODEL.workspaces[1]!, by: "ann", at: AT };
  const record: ws.ExportRecord = { line: "record", folder: "one", path: "items/a", data: { text: "two\nlines" } };
  const text = (...lines: ws.ExportLine[]): string => lines.map(ws.exportLineText).join("");

  it("comes back with each line, and a file that stopped too soon is a problem", () => {
    expect(ws.readExport(text(header, record, { line: "end", folders: 0, records: 1 }))).toEqual({ ok: true, header, folders: [], records: [record] });
    expect(ws.readExport(text(header, record))).toMatchObject({ ok: false, problems: ["the file has no end line, so it is not complete."] });
    expect(ws.readExport(text(header, { line: "end", folders: 0, records: 1 }))).toMatchObject({ ok: false });
    expect(ws.readExport(`${text(header)}{"line":"rec`)).toMatchObject({ ok: false });
    expect(ws.readExport(text(record, { line: "end", folders: 0, records: 1 }))).toMatchObject({ ok: false });
  });
});
