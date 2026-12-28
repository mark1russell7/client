/**
 * The tools that `@procedures/bundle-assistant` adds to the dev-tools MCP server, compared with committed lists. A host opts
 * in with `MCP_BUNDLES`, so the lists of the default server (`tools.test.ts`) do not have these tools.
 *
 * - `assistant.tools.snapshot.txt` has the names, and `assistant.effects.snapshot.txt` has the hints.
 * - `assistant.schemas.snapshot.json` has the input schemas, one tool on each line. A new version of the home of a generated procedure can change them.
 *
 * To accept an intended change, start the test with `UPDATE_TOOL_SCHEMAS=1` and read the diff of the three files.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { proceduresWithoutText } from "@procedures/compiler";
import { geoAdmin1Manifest, geoFipsManifest, geoManifest, geoProjectionManifest, geoShapefileManifest } from "@procedures/geo/module";
import { hintsOf, listTools, packageDir, portable, withServer, type ListedTool } from "../test/built-server.js";

/** This function reads a list of names of this package, one on each line. */
const linesOf = (name: string): string[] => readFileSync(join(packageDir, name), "utf8").trim().split(/\r?\n/);

/** This function writes a pin file when `UPDATE_TOOL_SCHEMAS` is 1. */
function update(name: string, text: string): void {
  if (process.env["UPDATE_TOOL_SCHEMAS"] === "1") writeFileSync(join(packageDir, name), text);
}

describe("the dev-tools MCP server with the tools of the assistant", () => {
  let added: readonly ListedTool[] = [];
  let names: ReadonlySet<string> = new Set();

  beforeAll(async () => {
    const tools = await withServer(listTools, { MCP_BUNDLES: "@procedures/bundle-mcp,@procedures/bundle-assistant" });
    const own = new Set(linesOf("tools.snapshot.txt"));
    names = new Set(tools.map(({ name }) => name));
    added = tools.filter(({ name }) => !own.has(name));
    // The second bundle removes no tool of the first
    expect([...own].filter((name) => !names.has(name))).toEqual([]);
  }, 60_000);

  it("exposes exactly the tools in assistant.tools.snapshot.txt", () => {
    const list = added.map(({ name }) => name);
    update("assistant.tools.snapshot.txt", `${list.join("\n")}\n`);
    expect(list).toEqual(linesOf("assistant.tools.snapshot.txt"));
  });

  it("gives each tool the hints of assistant.effects.snapshot.txt, and no tool changes anything", () => {
    const list = added.map(({ name, annotations }) => `${name}: ${hintsOf(annotations)}`);
    update("assistant.effects.snapshot.txt", `${list.join("\n")}\n`);
    expect(list).toEqual(linesOf("assistant.effects.snapshot.txt"));
    expect(added.filter(({ annotations }) => annotations?.readOnlyHint !== true)).toEqual([]);
  });

  it("gives each tool the input schema of assistant.schemas.snapshot.json", () => {
    const schemas = added.map(({ name, inputSchema }): [string, unknown] => [name, portable(inputSchema)]);
    const lines = schemas.map(([name, schema]) => `  ${JSON.stringify(name)}: ${JSON.stringify(schema)}`);
    update("assistant.schemas.snapshot.json", `{\n${lines.join(",\n")}\n}\n`);
    expect(Object.fromEntries(schemas)).toEqual(JSON.parse(readFileSync(join(packageDir, "assistant.schemas.snapshot.json"), "utf8")));
  });

  it("has each generated procedure of geo with a text for each field, and no other one", () => {
    const manifests = [geoManifest, geoAdmin1Manifest, geoFipsManifest, geoProjectionManifest, geoShapefileManifest];
    const withoutText = new Set(manifests.flatMap(proceduresWithoutText));
    const generated = manifests.flatMap(({ procedures }) => procedures.map(({ path }) => path.join(".")));
    expect(generated.length).toBeGreaterThan(50);
    expect(generated.filter((key) => names.has(key) === withoutText.has(key))).toEqual([]);
  });
});
