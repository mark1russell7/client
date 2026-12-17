/**
 * The tests of the rights of a call. The property tests hold the one rule of the SDK: a call never has a right that the
 * app does not need, or a right that the caller does not have. Their seeds come from `rigor-generators`.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { APP_FAMILIES, APP_RIGHTS, rightOfProcedure } from "./families.js";
import { exposeOfRights, permitsProcedure, proceduresOfRights, rightsOfCall } from "./rights.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`apps rights: ${name}`), numRuns: 500 });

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
