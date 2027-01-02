/** The right of each procedure `datastore.*`: the table and the module name the same procedures. */

import { appFamily, appFamiliesOf, carryRights } from "@procedures/access/app-rights";
import { pathToKey } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { DATASTORE_RIGHTS } from "./app-rights.js";
import { datastoreModule } from "./module.js";

const names = datastoreModule.procedures.map((procedure) => pathToKey(procedure.path)).sort();

describe("the rights of the procedures of the module", () => {
  it("names each procedure of the module one time, and no other one", () => {
    expect(DATASTORE_RIGHTS.procedures.map(({ name }) => name).sort()).toEqual(names);
  });

  it("is in the metadata of each procedure, so a host reads it from its registry", () => {
    const families = appFamiliesOf(datastoreModule.procedures);
    expect(families.map(({ name }) => name)).toEqual(["tables"]);
    expect(families.flatMap(({ procedures }) => procedures.map(({ name }) => name)).sort()).toEqual(names);
  });

  it("stops a module with a procedure that has no right", () => {
    const short = appFamily("tables", "Tables", { read: ["datastore.capabilities"] });
    expect(() => carryRights(datastoreModule.procedures, short)).toThrow(/has no right for "datastore\./);
  });
});
