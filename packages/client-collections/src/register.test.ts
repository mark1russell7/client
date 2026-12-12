import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import { registerCollectionsProcedures } from "./module.js";

const PATHS = [
  ["collections", "keyBetween"],
  ["collections", "normalizeRanges"],
  ["collections", "hashString"],
];

describe("registration", () => {
  it("registers nothing on an import of the root or of ./module, and registers the procedures on an import of ./register", async () => {
    await import("./index.js");
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    const registry = new ProcedureRegistry();
    registerCollectionsProcedures(registry);
    for (const path of PATHS) expect(registry.get(path)).toBeDefined();
    await import("./register.js");
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
  });
});
