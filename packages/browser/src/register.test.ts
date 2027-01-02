import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import * as root from "./index.js";

const PATHS = [["browser", "screenshot"], ["browser", "find"], ["browser", "bookmarks", "list"], ["browser", "bookmarks", "read"]];

describe("registration", () => {
  it("registers nothing on an import of the root, and registers each procedure on an import of ./register", async () => {
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerBrowserProcedures(registry);
    for (const path of PATHS) expect(registry.get(path)).toBeDefined();
    await import("./register.js");
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
    expect(root.browserModule.procedures.map((procedure) => procedure.path)).toEqual(PATHS);
  });

  it("refuses a bad entry of allow at the start of the host", () => {
    expect(() => root.createBrowserModule({ allow: ["shop.example:99999"] })).toThrow(/is not in 1 to 65535/);
  });
});
