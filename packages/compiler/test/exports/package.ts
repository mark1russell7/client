/** The helper of the tests of the generator and of its loader: a small package from a text of declarations. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Client, ProcedureRegistry, registerModules } from "@procedures/client/browser";
import { generateExportsManifest, type ExportsOverlay } from "../../src/generate.js";
import { exportsModule, type ExportsFunctionsSource } from "../../src/exports/load.js";
import { EXPORTS_MANIFEST_FORMAT, type ExportProcedure, type ExportsManifest } from "../../src/exports/types.js";
import { stubTransport } from "../harness.js";

/** The effects of a function that reads nothing and changes nothing. */
export const PURE = { reads: [], writes: [] } as const;

/**
 * The time limit of a test that starts a TypeScript program. With coverage on a busy CI runner, one start takes
 * more than the default of vitest (5 s). A hang still fails at this limit.
 */
export const GENERATE_TIMEOUT = 30_000;

/** The name and the namespace of each package of this helper. */
export const PACKAGE = "demo";

/**
 * This function gives the manifest of a package from the text of its declarations. `files` has the other
 * files of the package by their path, for example `node_modules/@scope/pkg/index.d.ts`.
 */
export function manifestOfText(declarations: string, overlay: ExportsOverlay = { effects: PURE }, files: Readonly<Record<string, string>> = {}): ExportsManifest {
  const folder = mkdtempSync(join(tmpdir(), "procedures-declarations-"));
  try {
    for (const [name, text] of Object.entries({ "package.json": `{ "name": "${PACKAGE}", "type": "module" }`, ...files, "index.d.ts": declarations })) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    return generateExportsManifest({ declarations: join(folder, "index.d.ts"), package: PACKAGE, namespace: [PACKAGE], overlay });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** This function gives a manifest with the procedures of a test, written by hand. */
export function manifestOfProcedures(procedures: ReadonlyArray<Partial<ExportProcedure> & { readonly name: string }>, $defs: ExportsManifest["$defs"] = {}): ExportsManifest {
  return {
    format: EXPORTS_MANIFEST_FORMAT,
    package: PACKAGE,
    entry: ".",
    namespace: [PACKAGE],
    $defs,
    procedures: procedures.map((procedure) => ({ path: [PACKAGE, procedure.name], params: [], input: { type: "object", properties: {} }, output: {}, effects: PURE, ...procedure })),
    exempt: [],
    others: { classes: [], values: 0, types: 0 },
  };
}

/** This function gives a client with the procedures of a manifest. */
export function clientOf(manifest: ExportsManifest, functions: ExportsFunctionsSource): Client {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifest, functions)]);
  return new Client({ transport: stubTransport }).useRegistry(registry);
}
