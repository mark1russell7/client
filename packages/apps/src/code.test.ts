/**
 * The tests of the code parts of a manifest: the fields, each problem with the path of its field, and the one rule of the needs.
 * The unit tests change one field of the app of `code-samples.ts`. The property test compares the check with the rule of a call.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { HEALTH, HOST_PROCEDURES } from "../test/code-samples.js";
import { checkApp, describeApp, type CheckAppOptions } from "./check.js";
import { NO_CODE, operationWrites, readCode, rightsOfHost } from "./code.js";
import { APP_RIGHTS, readRights, refusalOfCall } from "./families.js";
import { APP_CODE_LIMIT } from "./schema.js";
import type { AppManifest, AppProblem } from "./types.js";

/** The app as plain JSON that a test can change. */
type Draft = Record<string, any>;

/** The options of the host of the tests. */
const HOST: CheckAppOptions = { source: "folder", open: HOST_PROCEDURES };

const draft = (change: (app: Draft) => void): AppManifest => {
  const app = structuredClone(HEALTH) as Draft;
  change(app);
  return app as AppManifest;
};
const check = (change: (app: Draft) => void, options: CheckAppOptions = HOST): readonly AppProblem[] => checkApp(draft(change), options).problems;
const problemsOf = (change: (app: Draft) => void, options?: CheckAppOptions): string[] => check(change, options).map((problem) => `${problem.code} ${problem.pointer}`);

describe("the code parts of a manifest", () => {
  it("have no problem in the app of the tests, and readCode gives them", () => {
    expect(checkApp(HEALTH, HOST)).toEqual({ ok: true, problems: [] });
    expect(checkApp(HEALTH)).toEqual({ ok: true, problems: [] });
    expect(readCode(HEALTH, HOST)).toEqual({ code: { components: HEALTH.components, procedures: HEALTH.procedures, rights: ["workflows.read"] }, problems: [] });
    expect(describeApp(HEALTH)).toMatchObject({ components: ["health-card"], procedures: ["health.read"] });
  });

  it("are absent in an app that names none, also in a saved app with a right", () => {
    const plain = draft((app) => { delete app["components"]; delete app["procedures"]; });
    expect(checkApp(plain, { source: "saved" })).toEqual({ ok: true, problems: [] });
    expect(readCode(plain, { source: "saved" })).toEqual({ code: { ...NO_CODE, rights: ["workflows.read"] }, problems: [] });
    expect(readCode({ ...plain, needs: { powers: {}, apps: [] } })).toEqual({ code: NO_CODE, problems: [] });
    expect(describeApp(plain)).toMatchObject({ components: [], procedures: [] });
  });

  it.each<[string, string, (app: Draft) => void]>([
    ["a module out of the folder", "code-form /components/0/module", (app) => (app["components"][0].module = "../front/apps.ts")],
    ["a module in the data of the page", "code-form /procedures/0/module", (app) => (app["procedures"][0].module = "db/notes/code.ts")],
    ["an export that is not a name", "code-form /procedures/0/export", (app) => (app["procedures"][0].export = "a.b")],
    ["an unknown field", "code-form /components/0/script", (app) => (app["components"][0].script = "x")],
    ["an absent field", "code-form /procedures/0/calls", (app) => delete app["procedures"][0].calls],
    ["an event with no name", "code-form /components/0/on/", (app) => (app["components"][0].on = { "": "health.read" })],
    ["an empty list", "code-form /components", (app) => (app["components"] = [])],
    ["a list that is not a list", "code-form /procedures", (app) => (app["procedures"] = "health")],
    ["two components of one name", "code-name /components/1/name", (app) => app["components"].push(app["components"][0])],
    ["two procedures of one name", "code-name /procedures/1/name", (app) => app["procedures"].push(app["procedures"][0])],
    ["data from a procedure that the app does not have", "code-link /components/0/data", (app) => (app["components"][0].data = "workflows.list")],
    ["an event to a procedure that the app does not have", "code-link /components/0/on/check", (app) => (app["components"][0].on = { check: "workflows.run" })],
    ["props that do not fit their schema", "code-props /components/0/props", (app) => (app["components"][0].props = {})],
    ["absent props that the schema needs", "code-props /components/0/props", (app) => delete app["components"][0].props],
    ["a schema that is not a JSON Schema", "code-props /components/0/schema", (app) => (app["components"][0].schema = { type: "no-type" })],
    ["a call with no right for it", "code-needs /procedures/0/calls/0", (app) => (app["needs"].rights = [])],
    ["a call in an app with no list of rights", "code-needs /procedures/0/calls/0", (app) => delete app["needs"].rights],
    ["a call that writes with a right that only reads", "code-needs /procedures/0/calls/1", (app) => (app["procedures"][0].calls = ["workflows.list", "workflows.remove"])],
    ["a call that no right gives", "code-needs /procedures/0/calls/0", (app) => (app["procedures"][0].calls = ["host.exec"])],
    ["a call that the host does not open", "code-needs /procedures/0/calls/0", (app) => (app["procedures"][0].calls = ["workflow.check"])],
    ["a right that the host does not have", "unknown-right /needs/rights/0", (app) => (app["needs"].rights = ["pages.read"])],
  ])("finds %s", (_name, problem, change) => {
    expect(problemsOf(change)).toEqual([problem]);
  });

  it("finds a procedure with the name of no operation", () => {
    const orphan = (app: Draft): void => { app["procedures"].push({ ...app["procedures"][0], name: "health.other" }); };
    expect(problemsOf(orphan)).toEqual(["code-name /procedures/1/name"]);
  });

  it("refuses a call that writes when its operation writes nothing, also with the right", () => {
    const write = (app: Draft): void => { app["needs"].rights = ["workflows.write"]; app["procedures"][0].calls = ["workflows.remove"]; };
    expect(check(write)).toEqual([expect.objectContaining({ code: "code-needs", message: expect.stringContaining('the operation "health.read" writes nothing') as string })]);
    expect(problemsOf((app) => { write(app); app["operations"][0].writes = ["health"]; })).toEqual([]);
    expect(operationWrites(HEALTH, "health.read")).toBe(false);
    expect(operationWrites({ operations: [{ name: "a", writes: ["b"] }] }, "a")).toBe(true);
    expect(operationWrites(HEALTH, "toString")).toBe(false);
  });

  it("refuses the code parts of a saved app, and does not read their schemas", () => {
    expect(problemsOf(() => undefined, { source: "saved" })).toEqual(["code-place /components"]);
    expect(problemsOf((app) => delete app["components"], { source: "saved" })).toEqual(["code-place /procedures"]);
    expect(problemsOf((app) => (app["components"][0].schema = { type: "no-type" }), { source: "saved" })).toEqual(["code-place /components"]);
    expect(problemsOf((app) => (app["components"][0].script = "x"), { source: "saved" })).toEqual(["code-form /components/0/script", "code-place /components"]);
    expect(readCode(HEALTH, { source: "saved" }).code).toBe(NO_CODE);
  });

  it("gives no code of a manifest with a problem", () => {
    expect(readCode(draft((app) => (app["needs"].rights = [])), HOST).code).toBe(NO_CODE);
    // The problem of the right is in checkApp, so readCode has no problem here. It also gives no code.
    expect(readCode(draft((app) => (app["needs"].rights = ["workflows.read", "all"])), HOST)).toEqual({ code: NO_CODE, problems: [] });
  });

  it("have the checks of the other parts next to a problem of their form, and none next to a problem of the schema", () => {
    const bad = (app: Draft): void => { app["components"][0].script = "x"; app["access"].grants[0].role = "nobody"; };
    expect(problemsOf(bad)).toEqual(["unknown-role /access/grants/0/role", "code-form /components/0/script"]);
    expect(problemsOf((app) => { bad(app); app["identity"].name = "No"; })).toEqual(["schema /identity/name", "code-form /components/0/script"]);
  });

  it("have words that a person can use", () => {
    const words = (change: (app: Draft) => void): string => check(change)[0]!.message;
    expect(words((app) => (app["components"][0].module = "x.js"))).toContain("A module is a .ts file in the folder of the app");
    expect(words((app) => (app["components"][0].export = "1"))).toContain("An export is the name of a value of the module.");
    expect(words((app) => (app["components"][0].name = "X"))).not.toContain("A module");
    expect(words((app) => (app["components"][0].schema = { type: "no-type" }))).toMatch(/"health-card" is not a JSON Schema\. At "\/type"/);
    expect(words((app) => (app["components"][0].props = {}))).toMatch(/"health-card" do not fit its schema\. At "\/action"/);
    expect(words((app) => (app["needs"].rights = ["all"]))).toContain("The known rights are: tables.read, tables.write, workflows.read, workflows.write.");
  });

  it("have a limit for each list", () => {
    const calls = (count: number) => (app: Draft): void => { app["procedures"][0].calls = Array.from({ length: count }, () => "workflows.list"); };
    expect(problemsOf(calls(APP_CODE_LIMIT))).toEqual([]);
    expect(problemsOf(calls(APP_CODE_LIMIT + 1))).toEqual(["code-form /procedures/0/calls"]);
  });
});

describe("the rights of a host", () => {
  it("are those of its procedures, and a wrong name is an error", () => {
    expect(rightsOfHost()).toBe(APP_RIGHTS);
    expect(rightsOfHost({ open: HOST_PROCEDURES })).toEqual(["tables.read", "tables.write", "workflows.read", "workflows.write"]);
    expect(() => checkApp(HEALTH, { open: new Set(["host.exec"]) })).toThrow(RangeError);
  });

  it("permit a call in the check only when the scope of the running handler permits it", () => {
    const names = [...HOST_PROCEDURES, "workflow.check", "host.exec", "constructor"];
    fc.assert(
      fc.property(fc.subarray([...rightsOfHost(HOST)]), fc.uniqueArray(fc.constantFrom(...names), { maxLength: 4 }), fc.boolean(), (rights, calls, writes) => {
        const app = draft((one) => { one["needs"].rights = rights; one["procedures"][0].calls = calls; if (writes) one["operations"][0].writes = ["health"]; });
        const given = writes ? rights : readRights(rights);
        const refused = calls.flatMap((call, index) => (refusalOfCall(given, call, HOST_PROCEDURES) === undefined ? [] : [`/procedures/0/calls/${index}`]));
        expect(checkApp(app, HOST).problems.map((problem) => [problem.code, problem.pointer])).toEqual(refused.map((pointer) => ["code-needs", pointer]));
      }),
      { seed: seedOf("apps: the needs of the code parts"), numRuns: 300 },
    );
  });
});
