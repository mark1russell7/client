// The share of a project: one record grant for each record, the mark of the project, and the end of the share.
import { describe, expect, it } from "vitest";
import { addRecordGrant, canReadRecord, type RecordGrantModel } from "../workspaces/index.js";
import { projectGrants, projectMark, projectShareRows, shareProject, unshareProject, type Shareable } from "./index.js";

const AT = "2026-12-20T09:00:00Z";
const PROJECT = "20261220-090000-a1b2";

// The fallback of the labels is Hidden, because no grant opens a record of the fallback.
// Garden has an owner (ann) and a member (bo). Shed has an owner (di) and a reader (ed).
const BASE: RecordGrantModel = {
  people: ["ann", "bo", "di", "ed"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "hidden", title: "Hidden", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "garden", title: "Garden", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }], budget: { share: 40 } },
    { id: "shed", title: "Shed", members: [{ person: "di", role: "owner" }, { person: "ed", role: "reader" }], budget: { share: 50 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "hidden" },
};
const plants: Shareable = { record: { kind: "table", id: "plants" }, home: "garden", title: "Plants" };
const water: Shareable = { record: { kind: "workflow", id: "water" }, home: "garden", title: "Water" };
const tools: Shareable = { record: { kind: "table", id: "tools" }, home: "shed", title: "Tools" };
const share = (model: RecordGrantModel, records: readonly Shareable[], by = "ann") => shareProject(model, { project: PROJECT, grantee: "shed", records, access: ["read"], why: "Plan the beds.", by, at: AT });

describe("the share of a project", () => {
  it("opens each record with one grant, and a second share adds only the new records", () => {
    const first = share(BASE, [plants]);
    expect(first).toMatchObject({ changed: 1, refused: [] });
    const model = { ...BASE, recordGrants: first.recordGrants };
    expect(canReadRecord(model, "ed", "garden", plants.record)).toBe(true);
    expect(canReadRecord(model, "ed", "garden", water.record)).toBe(false);
    expect(projectShareRows(model, PROJECT, [plants, water])).toEqual([{ id: "shed", title: "Shed", access: ["read"], active: 1, waiting: 0, missing: 1 }]);
    const second = share(model, [plants, water]);
    expect(second.changed).toBe(1);
    expect(second.recordGrants).toHaveLength(2);
    expect(second.recordGrants[0]).toBe(first.recordGrants[0]);
  });

  it("skips a record of the grantee, and tells why a record stays out", () => {
    expect(share(BASE, [tools])).toEqual({ recordGrants: [], changed: 0, refused: [] });
    const result = share(BASE, [plants], "ed");
    expect(result).toMatchObject({ changed: 0, refused: [{ title: "Plants" }] });
    expect(result.refused[0]!.problem).toMatch(/does not write "garden"/);
  });

  it("lets the grant of a member wait for the owner of the home", () => {
    const result = share(BASE, [plants], "bo");
    const model = { ...BASE, recordGrants: result.recordGrants };
    expect(projectShareRows(model, PROJECT, [plants])).toEqual([{ id: "shed", title: "Shed", access: ["read"], active: 0, waiting: 1, missing: 0 }]);
    expect(canReadRecord(model, "ed", "garden", plants.record)).toBe(false);
  });

  it("ends the share, and leaves a grant that a person made for one record", () => {
    const own = addRecordGrant(BASE, { record: water.record, home: "garden", grantee: "shed", access: ["read"], why: "By hand.", by: "ann", at: AT });
    if (!own.ok) throw new Error(own.problem);
    const model = { ...BASE, recordGrants: share({ ...BASE, recordGrants: own.recordGrants }, [plants, water]).recordGrants };
    expect(projectGrants(model, PROJECT).map((grant) => grant.why)).toEqual([`${projectMark(PROJECT)}Plan the beds.`]);
    const ended = unshareProject(model, { project: PROJECT, grantee: "shed", by: "ann", at: AT });
    expect(ended).toMatchObject({ changed: 1, refused: [] });
    expect(ended.recordGrants).toEqual(own.recordGrants);
    const refused = unshareProject(model, { project: PROJECT, grantee: "shed", by: "bo", at: AT });
    expect(refused).toMatchObject({ changed: 0, refused: [{ title: "plants" }] });
  });
});
