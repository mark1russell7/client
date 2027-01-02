/**
 * The tests of the rights of an app: the rights of a call, and the check of a call against them. The property tests hold the one rule of the SDK: a call never has a right that the
 * app does not need, or a right that the caller does not have. Their seeds come from `rigor-generators`.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createProcedure, type AnyProcedure, type Effects } from "@procedures/client";
import { z } from "zod";
import { appFamiliesOf, appFamily, carriedRight, carryRights, createAppRights, rightsOfCall, type AppFamily } from "./app-rights.js";

/** A list of families, as the packages and a host give it. The module under test names no procedure. */
const APP_FAMILIES: readonly AppFamily[] = [
  appFamily("tables", "Tables and their rows", { read: ["datastore.tables", "datastore.rows", "datastore.query"], write: ["datastore.rowSave", "datastore.rowDelete"], manage: ["datastore.tableMake", "datastore.change"] }),
  appFamily("workflows", "Workflow documents", { read: ["workflow.check", "workflows.list", "workflows.read", "workflows.readRun"], write: ["workflow.create", "workflows.save", "workflows.remove", "workflows.run"] }),
  appFamily("pages", "Pages and their components", { read: ["pages.read", "pages.draw"], write: ["pages.change"] }),
  appFamily("apps", "Apps and their manifests", { read: ["apps.check"] }),
];
const { names: APP_RIGHTS, exposeOfRights, permitsProcedure, proceduresOfRights, readRights, refusalOfCall, rightOfProcedure, rightsOfProcedures } = createAppRights(APP_FAMILIES);

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`apps rights: ${name}`), numRuns: 500 });

/** The name of each procedure of the families. */
const NAMES = APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name));
/** The names of the procedures that a made-up host opens to an app. `datastore.tables` is not one of them. */
const HOST = [
  "datastore.rows",
  "datastore.query",
  "datastore.rowSave",
  "datastore.rowDelete",
  "datastore.tableMake",
  "datastore.change",
  "workflows.list",
  "workflows.read",
  "workflows.readRun",
  "workflows.save",
  "workflows.remove",
  "workflows.run",
];
const OPEN = new Set(HOST);

/** A right: most are known, and some are names that no family has. */
const rightArb = fc.oneof({ weight: 6, arbitrary: fc.constantFrom(...APP_RIGHTS) }, { weight: 1, arbitrary: fc.constantFrom("tables", "tables.*", "*", "admin", "__proto__") });
/** A list of rights, with duplicates. */
const rightsArb = fc.array(rightArb, { maxLength: 10 });

/** Made-up roles of a caller, and the rights of each role. */
const ROLES = {
  owner: [...APP_RIGHTS],
  editor: ["tables.read", "tables.write", "workflows.read", "pages.read"],
  reader: ["tables.read", "pages.read"],
  stranger: [],
} as const;

describe("rightsOfCall", () => {
  it("gives the rights that the app needs and the caller has, in the order of the needs", () => {
    expect(rightsOfCall({ rights: ["pages.read", "tables.write", "tables.read"] }, ["tables.read", "pages.read", "apps.read"])).toEqual(["pages.read", "tables.read"]);
  });

  it("gives no right to an app with no rights in its needs, also for a caller with each right", () => {
    expect(rightsOfCall({}, APP_RIGHTS)).toEqual([]);
    expect(rightsOfCall({ rights: [] }, APP_RIGHTS)).toEqual([]);
  });

  it("does not read a name as a pattern", () => {
    expect(rightsOfCall({ rights: ["*", "tables.*"] }, APP_RIGHTS)).toEqual([]);
    expect(rightsOfCall({ rights: ["tables.write"] }, ["*", "tables.*"])).toEqual([]);
  });

  it("never gives more than the needs of the app, or more than the rights of the caller", () => {
    fc.assert(
      fc.property(rightsArb, rightsArb, (needs, caller) => {
        for (const right of rightsOfCall({ rights: needs }, caller)) {
          expect(needs).toContain(right);
          expect(caller).toContain(right);
        }
      }),
      params("never more"),
    );
  });

  it("drops no right that is in the two lists, and gives each right one time", () => {
    fc.assert(
      fc.property(rightsArb, rightsArb, (needs, caller) => {
        const result = rightsOfCall({ rights: needs }, caller);
        for (const right of needs) if (caller.includes(right)) expect(result).toContain(right);
        expect(new Set(result).size).toBe(result.length);
      }),
      params("never less"),
    );
  });

  it("gives the same rights for the same sets: the order and the duplicates of the caller change nothing", () => {
    type Input = { readonly needs: readonly string[]; readonly caller: readonly string[] };
    const none = { param: fc.constant(null) };
    checkRelations(
      ({ needs, caller }: Input) => rightsOfCall({ rights: needs }, caller),
      [
        invariant<Input, string[], null>("the caller in the reverse order", { ...none, change: ({ needs, caller }) => ({ needs, caller: [...caller].reverse() }) }),
        invariant<Input, string[], null>("the rights of the caller two times", { ...none, change: ({ needs, caller }) => ({ needs, caller: [...caller, ...caller] }) }),
        invariant<Input, string[], null>("the result as the rights of the caller", { ...none, change: ({ needs, caller }) => ({ needs, caller: rightsOfCall({ rights: needs }, caller) }) }),
      ],
      fc.record({ needs: rightsArb, caller: rightsArb }),
      { numRuns: 500, parameters: { seed: seedOf("apps rights: relations") } },
    );
  });
});

describe("permitsProcedure and proceduresOfRights", () => {
  it.each(Object.entries(ROLES))("an app with the need tables.read cannot write a row or change a table, for the role %s", (_role, caller) => {
    const rights = rightsOfCall({ rights: ["tables.read"] }, caller);
    for (const name of ["datastore.rowSave", "datastore.rowDelete", "datastore.tableMake", "datastore.change"]) expect(permitsProcedure(rights, name)).toBe(false);
    expect(permitsProcedure(rights, "datastore.rows")).toBe((caller as readonly string[]).includes("tables.read"));
  });

  it("refuses a procedure outside the families, also with each right", () => {
    for (const name of ["shell.run", "tables.read", "", "__proto__", "constructor"]) expect(permitsProcedure(APP_RIGHTS, name)).toBe(false);
  });

  it("gives each procedure of the families for each right, and no procedure for no right", () => {
    expect(proceduresOfRights(APP_RIGHTS)).toEqual(APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name)));
    expect(proceduresOfRights([])).toEqual([]);
  });

  it("permits only procedures whose right the app needs and the caller has", () => {
    fc.assert(
      fc.property(rightsArb, rightsArb, (needs, caller) => {
        for (const name of proceduresOfRights(rightsOfCall({ rights: needs }, caller))) {
          expect(needs).toContain(rightOfProcedure(name));
          expect(caller).toContain(rightOfProcedure(name));
        }
      }),
      params("procedures"),
    );
  });

  it("gives the same answer for a path in exposeOfRights as for its name in permitsProcedure", () => {
    const names = [...APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name)), "shell.run"];
    fc.assert(
      fc.property(rightsArb, fc.constantFrom(...names), (rights, name) => {
        expect(exposeOfRights(rights)(name.split("."))).toBe(permitsProcedure(rights, name));
      }),
      params("expose"),
    );
    // A dot in a segment is not a separator, so this path is not `datastore.rows`
    expect(exposeOfRights(APP_RIGHTS)(["datastore.rows"])).toBe(false);
  });
});

describe("refusalOfCall", () => {
  it("gives no reason for a call that the rights permit, and the right that a refused call needs", () => {
    expect(refusalOfCall(["workflows.read"], "workflows.list")).toBeUndefined();
    expect(refusalOfCall(["workflows.read"], "workflows.remove")).toBe('"workflows.remove" needs the right "workflows.write", and the needs of the app do not have it.');
    expect(refusalOfCall([], "datastore.rows")).toBe('"datastore.rows" needs the right "tables.read", and the needs of the app do not have it.');
  });

  it("refuses a procedure that no family has, also with each right", () => {
    for (const name of ["shell.run", "tables.read", "", "__proto__", "constructor", "toString"]) expect(refusalOfCall(APP_RIGHTS, name)).toBe(`No right of an app gives "${name}".`);
  });

  it("refuses a procedure of the families that the host does not open, also with each right", () => {
    expect(refusalOfCall(APP_RIGHTS, "datastore.tables")).toBeUndefined();
    expect(refusalOfCall(APP_RIGHTS, "datastore.tables", OPEN)).toBe('No right of an app gives "datastore.tables".');
    expect(refusalOfCall(APP_RIGHTS, "apps.check", OPEN)).toBe('No right of an app gives "apps.check".');
  });

  it("does not open a procedure that only the list of the host has", () => {
    for (const name of ["shell.run", "constructor"]) expect(refusalOfCall(APP_RIGHTS, name, new Set([...HOST, name]))).toBe(`No right of an app gives "${name}".`);
  });

  it("opens for each right exactly the procedures of the host with that right", () => {
    const table = Object.fromEntries(rightsOfProcedures(HOST).map((right) => [right, NAMES.filter((name) => refusalOfCall([right], name, OPEN) === undefined)]));
    expect(table).toEqual({
      "tables.read": ["datastore.rows", "datastore.query"],
      "tables.write": ["datastore.rowSave", "datastore.rowDelete"],
      "tables.manage": ["datastore.tableMake", "datastore.change"],
      "workflows.read": ["workflows.list", "workflows.read", "workflows.readRun"],
      "workflows.write": ["workflows.save", "workflows.remove", "workflows.run"],
    });
  });

  it("never permits more with the list of a host than without it", () => {
    fc.assert(
      fc.property(rightsArb, fc.constantFrom(...NAMES, "shell.run"), fc.subarray(NAMES), (rights, name, open) => {
        const permitted = refusalOfCall(rights, name, new Set(open)) === undefined;
        expect(permitted).toBe(open.includes(name) && permitsProcedure(rights, name));
      }),
      params("open"),
    );
  });
});

describe("readRights", () => {
  it("gives the rights that only read, and no name that no family has", () => {
    expect(readRights(APP_RIGHTS)).toEqual(["tables.read", "workflows.read", "pages.read", "apps.read"]);
    expect(readRights(["tables.write", "secrets.read", ".read", "tables.read"])).toEqual(["tables.read"]);
  });

  it("leaves a call that writes with no right", () => {
    const rights = readRights(["workflows.read", "workflows.write"]);
    expect(refusalOfCall(rights, "workflows.list", OPEN)).toBeUndefined();
    expect(refusalOfCall(rights, "workflows.remove", OPEN)).toContain('needs the right "workflows.write"');
  });
});

describe("rightsOfProcedures", () => {
  it("gives the rights that a manifest can name on a host, one time each, in the order of the families", () => {
    expect(rightsOfProcedures([...HOST].reverse())).toEqual(["tables.read", "tables.write", "tables.manage", "workflows.read", "workflows.write"]);
    expect(rightsOfProcedures(NAMES)).toEqual(APP_RIGHTS);
    expect(rightsOfProcedures([])).toEqual([]);
  });

  it("throws for a name that no family has, and the words name it", () => {
    expect(() => rightsOfProcedures(["datastore.rows", "datastore.rowz"])).toThrow(new RangeError('No right of an app gives "datastore.rowz", so a host cannot open it to an app.'));
  });
});

/** A procedure with a right and effects in its metadata. */
const procedure = (path: readonly string[], metadata: Readonly<Record<string, unknown>> = {}): AnyProcedure =>
  createProcedure().path([...path]).input(z.object({})).output(z.unknown()).meta({ description: "A plant", ...metadata }).handler(async () => null).build();
const WRITES: Effects = { reads: [], writes: ["garden"], idempotent: true, destructive: false };

describe("carriedRight", () => {
  it("gives the right of the metadata, and undefined for a procedure with none", () => {
    expect(carriedRight(procedure(["garden", "list"], { appRight: "garden.read" }))).toBe("garden.read");
    expect(carriedRight(procedure(["garden", "list"]))).toBeUndefined();
  });

  it.each([["garden"], [".read"], ["garden."], ["garden.read.all"], ["Garden.read"], ["garden.*"], [""], [7], [null]])("refuses the right %j, because it has no family and level", (appRight) => {
    expect(() => carriedRight(procedure(["garden", "list"], { appRight }))).toThrow(new RangeError('The right of "garden.list" is not a family and a level, for example "tables.read".'));
  });

  it("refuses a right that only reads on a procedure that declares a write", () => {
    expect(() => carriedRight(procedure(["garden", "plant"], { appRight: "garden.read", effects: WRITES }))).toThrow('"garden.plant" declares a write, so it cannot carry the right "garden.read"');
    expect(carriedRight(procedure(["garden", "plant"], { appRight: "garden.write", effects: WRITES }))).toBe("garden.write");
    expect(carriedRight(procedure(["garden", "list"], { appRight: "garden.read", effects: { ...WRITES, writes: [] } }))).toBe("garden.read");
  });
});

describe("carryRights", () => {
  const family = appFamily("garden", "Gardens", { read: ["garden.list"], write: ["garden.plant"] });

  it("puts the right of each procedure in its metadata, and keeps the other parts", () => {
    const list = procedure(["garden", "list"], { tags: ["garden"] });
    const [carried] = carryRights([list], family);
    expect(carried).toEqual({ ...list, metadata: { ...list.metadata, appRight: "garden.read" } });
    expect(list.metadata["appRight"]).toBeUndefined();
  });

  it("refuses a procedure with no right, so a new procedure needs a decision", () => {
    expect(() => carryRights([procedure(["garden", "list"]), procedure(["garden", "dig"])], family)).toThrow(new RangeError('The family "garden" has no right for "garden.dig". Give the procedure a right.'));
  });
});

describe("appFamiliesOf", () => {
  it("opens a new procedure of a registry with no change of a list", () => {
    const rights = createAppRights(appFamiliesOf([procedure(["datastore", "foo"], { appRight: "tables.read" }), procedure(["garden", "list"], { appRight: "garden.read" }), procedure(["shell", "run"])], APP_FAMILIES));
    expect(rights.rightOfProcedure("datastore.foo")).toBe("tables.read");
    expect(rights.rightOfProcedure("garden.list")).toBe("garden.read");
    expect(rights.rightOfProcedure("shell.run")).toBeUndefined();
    expect(rights.families.map(({ name, title }) => [name, title])).toEqual([...APP_FAMILIES.map(({ name, title }) => [name, title]), ["garden", "garden"]]);
    expect(rights.names).toEqual([...APP_RIGHTS, "garden.read"]);
    expect(rights.readRights(["garden.read", "tables.write"])).toEqual(["garden.read"]);
  });

  it("gives the list with no change for a registry whose procedures carry the same rights", () => {
    expect(appFamiliesOf([], APP_FAMILIES)).toEqual(APP_FAMILIES);
    expect(appFamiliesOf([procedure(["datastore", "rows"], { appRight: "tables.read" })], APP_FAMILIES)).toEqual(APP_FAMILIES);
  });

  it("gives the right that the procedure carries and not the right of the list", () => {
    const rights = createAppRights(appFamiliesOf([procedure(["datastore", "rows"], { appRight: "tables.manage" })], APP_FAMILIES));
    expect(rights.rightOfProcedure("datastore.rows")).toBe("tables.manage");
    expect(rights.proceduresOfRights(["tables.read"])).toEqual(["datastore.tables", "datastore.query"]);
  });

  it("gives no family with no list and no right", () => {
    expect(appFamiliesOf([procedure(["shell", "run"])])).toEqual([]);
  });
});

describe("createAppRights", () => {
  it("refuses a procedure that is there two times", () => {
    expect(() => createAppRights([appFamily("garden", "Gardens", { read: ["garden.list"], write: ["garden.list"] })])).toThrow(new RangeError('The procedure "garden.list" is in the families two times.'));
  });

  it("refuses a right of a different family and a right with a bad form", () => {
    const wrong = (right: string): AppFamily => ({ name: "garden", title: "Gardens", procedures: [{ name: "garden.list", right }] });
    for (const right of ["tables.read", "garden", "garden.read.all"]) expect(() => createAppRights([wrong(right)])).toThrow(new RangeError(`The right "${right}" of "garden.list" is not a right of the family "garden".`));
  });
});
