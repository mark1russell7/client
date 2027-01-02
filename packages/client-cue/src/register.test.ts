import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import * as root from "./index.js";
import { manifest } from "./manifest.js";

/** The hand-written procedures. Their names stay. */
const HAND_WRITTEN = [
  ["cue", "add"],
  ["cue", "generate"],
  ["cue", "init"],
  ["cue", "remove"],
  ["cue", "validate"],
];

const PATHS = [...HAND_WRITTEN, ...manifest.procedures.map((procedure) => [...procedure.path])];

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedures on an import of ./register", async () => {
    expect(PATHS).toHaveLength(HAND_WRITTEN.length + 14);
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path), path.join(".")).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerCueProcedures(registry);
    for (const path of PATHS) expect(registry.get(path), path.join(".")).toBeDefined();
    await import("./register.js");
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path), path.join(".")).toBeDefined();
  });
});
