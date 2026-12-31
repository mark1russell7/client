/**
 * The parity gate of the workflow builder: a person in the builder and an agent over MCP have the same operations.
 *
 * The gate has two sources:
 * 1. the list of the operations of the builder as data (`builderOperations`). The document operations come from the
 *    table `OPERATIONS` of `@mark1russell7/workflow`. That package has no list of the store and runner operations, so
 *    `HOST_OPERATIONS` of this package lists them. A new store or runner action of a builder needs an entry there;
 * 2. the procedures that the two modules of the package register.
 *
 * It compares them with each other, and with the answer of a real MCP server to `tools/list`. It fails for an operation
 * with no procedure, a procedure with no operation, an operation with no tool, a tool with a different input schema than
 * its procedure, and a procedure that asks for a different access than the list says.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRegistry, describeRegistry, pathToKey, WORKSPACE_KEYWORD } from "@procedures/client";
import { connect, hostModules, startServer, type TestClient, type TestServer } from "../test/host.js";
import { builderOperations, HOST_OPERATIONS, type BuilderOperation } from "./operations.js";

/** An input schema by the key of a procedure or the name of a tool. */
type Schemas = Readonly<Record<string, unknown>>;

/** The access that an input schema asks for, from the mark of its field `workspace`. */
const accessOf = (schema: unknown): unknown => (schema as { properties?: { workspace?: Record<string, unknown> } }).properties?.workspace?.[WORKSPACE_KEYWORD];

/** This function gives JSON text with the keys in one order. */
const sorted = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) => (typeof item === "object" && item !== null && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1))) : item));

/** This function gives each gap of the parity. An empty list is a pass. */
function parityGaps(operations: readonly BuilderOperation[], procedures: Schemas, tools: Schemas): string[] {
  const keys = new Set(operations.map(({ procedure }) => procedure));
  const gaps = Object.keys(procedures).filter((key) => !keys.has(key)).map((key) => `${key}: a procedure with no operation of the builder`);
  for (const { id, procedure: key, access } of operations) {
    const schema = procedures[key];
    if (schema === undefined) gaps.push(`${id}: an operation with no procedure ${key}`);
    else if (accessOf(schema) !== access) gaps.push(`${id}: the procedure asks for the access ${String(accessOf(schema))}, and the list has ${String(access)}`);
    if (tools[key] === undefined) gaps.push(`${id}: an operation with no MCP tool ${key}`);
    else if (schema !== undefined && sorted(tools[key]) !== sorted(schema)) gaps.push(`${id}: the MCP tool ${key} has a different input schema than its procedure`);
  }
  return gaps;
}

const modules = hostModules();
/** The keys of the procedures of the package. A registry also has the procedures of the client itself. */
const own = new Set(modules.flatMap((module) => module.procedures).map(({ path }) => pathToKey(path)));
const manifest = describeRegistry(createRegistry(...modules)).procedures.map((entry) => ({ ...entry, key: pathToKey(entry.path) })).filter(({ key }) => own.has(key));
const procedures: Schemas = Object.fromEntries(manifest.map(({ key, input }) => [key, input]));
let server: TestServer;
let client: TestClient;
let tools: Schemas;

beforeAll(async () => {
  server = await startServer(modules);
  client = await connect(server.port, "reader");
  tools = Object.fromEntries((await client.tools()).map(({ name, inputSchema }) => [name, inputSchema]));
});

afterAll(async () => {
  await client.close();
  await server.stop();
});

describe("the parity of the workflow builder, the procedures and the MCP tools", () => {
  it("lists each operation that the builder has", () => {
    const ids = builderOperations().map(({ id }) => id);
    // The operations of the builder by their names: make, list, read, save, remove, add a job, edit a step, add an edge, check, run and read a run
    expect(ids).toEqual(expect.arrayContaining(["create", "list", "read", "save", "remove", "addJob", "addStep", "set", "setNeed", "check", "run", "readRun"]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives each operation its procedure and its MCP tool, with one input schema", () => {
    expect(parityGaps(builderOperations(), procedures, tools)).toEqual([]);
  });

  it("describes each host operation with the text of the list", () => {
    const described = new Map(manifest.map(({ key, description }) => [key, description]));
    for (const [id, { summary }] of Object.entries(HOST_OPERATIONS)) expect(described.get(`workflows.${id}`)).toBe(summary);
  });

  it("finds an operation with no procedure", () => {
    const { "workflows.remove": _gone, ...rest } = procedures;
    expect(parityGaps(builderOperations(), rest, tools)).toEqual(["remove: an operation with no procedure workflows.remove"]);
  });

  it("finds a procedure with no operation", () => {
    const list = builderOperations().filter(({ id }) => id !== "remove");
    expect(parityGaps(list, procedures, tools)).toEqual(["workflows.remove: a procedure with no operation of the builder"]);
  });

  it("finds a tool with a different input schema, and an operation with no tool", () => {
    const { "workflows.read": _gone, ...rest } = tools;
    const changed = { ...rest, "workflows.save": { type: "object", properties: { doc: {} } } };
    expect(parityGaps(builderOperations(), procedures, changed)).toEqual([
      "read: an operation with no MCP tool workflows.read",
      "save: the MCP tool workflows.save has a different input schema than its procedure",
    ]);
  });

  it("finds a procedure that asks for a different access than the list says", () => {
    const list = builderOperations().map((operation) => (operation.id === "save" ? { ...operation, access: "read" as const } : operation));
    expect(parityGaps(list, procedures, tools)).toEqual(["save: the procedure asks for the access write, and the list has read"]);
  });
});
