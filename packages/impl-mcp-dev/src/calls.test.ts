/**
 * The nested calls of the dev-tools MCP tools (deep dive MCP-3).
 *
 * The server sets `strictCalls`: a tool of code can call a procedure that is not a tool only when
 * its `metadata.calls` names it. These tests keep the declarations true and the reach visible:
 *
 * 1. Each tool of code runs here, in this process, with a sample input. An interceptor records
 *    each nested call and answers it with a fake, so no nested procedure runs (no docker, no
 *    file writes). Each recorded call to a procedure that is not a tool must be declared. The
 *    test runs each tool twice: once with `fs.exists` true and once false, to reach both paths.
 * 2. `reachable.snapshot.txt` pins the procedures that are not tools but that the tools can reach
 *    through their declarations. `shell.exec` (a shell string) and `cli.run` must never be there.
 *
 * A new tool needs a sample input in SAMPLES. If you change the reach on purpose, update
 * reachable.snapshot.txt: copy the "received" list from the failure message.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PROCEDURE_REGISTRY,
  callMatches,
  declaredCalls,
  hiddenReach,
  invokeProcedure,
  isDataDriven,
  outputValue,
  pathToKey,
  type Interceptor,
  type ProcedureOutput,
} from "@procedures/client";
import { exposeRule, mergeSurfaces } from "@procedures/mcp-server";
import * as bundle from "@procedures/bundle-mcp/register.js";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");

// A closed port and a short timeout: the mongo tools fail at once, with no server
process.env["MONGODB_URI"] = "mongodb://127.0.0.1:9/?serverSelectionTimeoutMS=200&connectTimeoutMS=200";

const surface = mergeSurfaces([bundle]);
const expose = exposeRule(surface!);

let tmp: string;
let workspace: string;

/** The sample input of each tool of code. A data-driven tool (client.*) calls only tools. */
function samples(): Record<string, unknown> {
  const db = join(tmp, "calls.db");
  const cwd = { cwd: tmp };
  // A workflow document with the job main and no step: the operations run on it, and a refusal is an answer too
  const flow = { type: "workflow", value: { name: "calls", triggers: [], jobs: { main: { type: "job", value: { steps: [] } } } } };
  return {
    // The core procedures that are not control flow: they make no nested call
    "client.all": { values: [true, true] },
    "client.any": { values: [false, true] },
    "client.constant": { value: 1 },
    "client.identity": { value: 1 },
    "client.none": { values: [false] },
    "client.not": { value: false },
    "client.throw": { message: "calls test" },
    "cue.add": { feature: "node", ...cwd },
    "cue.generate": cwd,
    "cue.init": { force: true, ...cwd },
    "cue.remove": { feature: "node", ...cwd },
    "cue.validate": cwd,
    // The generated procedures: functions of the library with no nested call. Two of them read the files of the installed library
    "cue.cueEvalArgs": { files: ["base.cue"], target: "package" },
    "cue.cueFileOf": { feature: "ts", target: "package" },
    "cue.cueFiles": { resolvedFeatures: ["ts"], target: "package", has: { $proc: ["client", "constant"], input: { value: true } } },
    "cue.dependenciesJsonText": { dependencies: ["ts"] },
    "cue.featureToFieldName": { feature: "vite-react" },
    "cue.generateFiles": { resolvedFeatures: ["ts"], cue: { packageJson: {}, patterns: ["dist"] }, existingPkg: null },
    "cue.generateTsconfigFiles": { resolvedFeatures: ["ts"] },
    "cue.gitignoreText": { patterns: ["dist"] },
    "cue.mergePackageJson": { generated: {}, existingPkg: null },
    "cue.presetFeatures": { preset: "lib" },
    "cue.readFeatures": {},
    "cue.resolveFeatures": { requested: ["ts"], manifest: { features: { ts: { dependencies: [] } }, presets: {} } },
    "cue.tsconfigPresetOf": { resolvedFeatures: ["ts"] },
    "cue.tsconfigPresetPath": { name: "lib" },
    "sqlite.execute": { dbPath: db, sql: "CREATE TABLE IF NOT EXISTS t (x INTEGER)" },
    "sqlite.query": { dbPath: db, sql: "SELECT 1 AS one" },
    "sqlite.tables": { dbPath: db },
    "sqlite.schema": { dbPath: db, table: "t" },
    // The generated procedures: a database in memory, so no file opens. The handle h_0 is not open
    "sqlite.openDatabase": { path: ":memory:" },
    "sqlite.userVersion": { db: { handle: "h_0" } },
    "sqlite.schemaVersion": { db: { handle: "h_0" } },
    "sqlite.tableColumns": { db: { handle: "h_0" }, table: "t" },
    "sqlite.addMissingColumns": { db: { handle: "h_0" }, table: "t", columns: { y: "TEXT" } },
    "sqlite.checkIntegrity": { db: { handle: "h_0" } },
    "sqlite.checkpoint": { db: { handle: "h_0" } },
    "handle.list": {},
    "handle.close": { handle: "h_0" },
    "docker.build": { context: ".", tag: "calls-test:0", ...cwd },
    "docker.compose.down": cwd,
    "docker.compose.up": cwd,
    "docker.exec": { container: "calls-test-none", command: "true" },
    "docker.logs": { container: "calls-test-none" },
    // A second input of the same tool after "#": with follow, docker.logs streams through shell.stream
    "docker.logs#follow": { container: "calls-test-none", follow: true },
    "docker.ps": {},
    // The pure transforms of roadmap R39
    "json.query": { value: { a: [1, 2] }, pointer: "/a/0" },
    "json.patch": { value: { a: 1 }, patch: [{ op: "replace", path: "/a", value: 2 }] },
    "json.diff": { from: { a: 1 }, to: { a: 2 } },
    "json.merge": { target: { a: 1 }, patch: { b: 2 } },
    "json.validate": { value: 1, schema: { type: "number" } },
    "yaml.parse": { text: "a: 1" },
    "yaml.stringify": { value: { a: 1 } },
    // The tools of roadmap R41
    "docker.compose.build": cwd,
    "docker.compose.logs": cwd,
    "docker.compose.ps": cwd,
    "docker.compose.restart": cwd,
    "docker.images": {},
    "docker.inspect": { targets: ["calls-test-none"] },
    "docker.network.create": { name: "calls-test-none" },
    "docker.network.list": {},
    "docker.network.remove": { networks: ["calls-test-none"] },
    "docker.tag": { source: "calls-test-none", target: "calls-test-none:1" },
    "docker.volume.create": { name: "calls-test-none" },
    "docker.volume.list": {},
    "docker.pull": { image: "calls-test-none" },
    "docker.rm": { containers: ["calls-test-none"] },
    "docker.run": { image: "calls-test-none" },
    "docker.stop": { containers: ["calls-test-none"] },
    "lib.audit": { rootPath: workspace },
    "lib.new": { name: "calls-test", rootPath: workspace },
    "lib.rename": { oldName: "@mark1russell7/calls-a", newName: "@mark1russell7/calls-b", rootPath: workspace },
    "lib.scan": { rootPath: workspace },
    "lib.graph": { rootPath: workspace },
    "lib.importCycles": { path: workspace },
    "logs.query": { dbPath: db },
    "logs.store": { dbPath: db, level: "info", message: "calls test" },
    "mongo.collections.create": { collection: "c" },
    "mongo.documents.distinct": { collection: "c", field: "x" },
    "mongo.documents.explain": { collection: "c" },
    "mongo.collections.drop": { collection: "c" },
    "mongo.collections.list": {},
    "mongo.collections.stats": { collection: "c" },
    "mongo.database.info": {},
    "mongo.database.ping": {},
    "mongo.documents.aggregate": { collection: "c", pipeline: [] },
    "mongo.documents.count": { collection: "c" },
    "mongo.documents.delete": { collection: "c", id: "000000000000000000000000" },
    "mongo.documents.find": { collection: "c" },
    "mongo.documents.get": { collection: "c", id: "000000000000000000000000" },
    "mongo.documents.insert": { collection: "c", document: { a: 1 } },
    "mongo.documents.update": { collection: "c", id: "000000000000000000000000", update: { $set: { a: 2 } } },
    "mongo.indexes.create": { collection: "c", keys: { a: 1 } },
    "mongo.indexes.drop": { collection: "c", name: "a_1" },
    "mongo.indexes.list": { collection: "c" },
    // The pnpm tools: each one starts pnpm through shell.run, and the fake answers it
    "pnpm.add": { packages: ["calls-test-none"], ...cwd },
    "pnpm.install": { frozen: true, ...cwd },
    "pnpm.list": cwd,
    "pnpm.outdated": cwd,
    "pnpm.remove": { packages: ["calls-test-none"], ...cwd },
    "pnpm.why": { packages: ["calls-test-none"], ...cwd },
    "procedure.define": { path: ["callstest", "defined"], aggregation: { $proc: ["client", "identity"], input: { value: 1 } } },
    "procedure.delete": { path: ["callstest", "defined"] },
    "procedure.export": { path: ["client", "identity"] },
    "procedure.get": { path: ["client", "identity"] },
    "procedure.manifest": { namespace: "client" },
    "procedure.search": { query: "identity" },
    // The check, the compiler, the diagram and the explanation read the registry. The program stays data (roadmap R22, R23).
    "program.check": { program: { $proc: ["client", "chain"], input: { steps: [{ $proc: ["client", "identity"], input: { value: 1 } }] } } },
    "program.compile": { program: { $proc: ["client", "identity"], input: { value: 1 } } },
    "program.diagram": { program: { $proc: ["client", "chain"], input: { steps: [{ $proc: ["client", "identity"], input: { value: 1 } }] } } },
    "program.explain": { program: { $proc: ["client", "identity"], input: { value: 1 } }, capability: { effects: { writes: [] } } },
    "procedure.list": {},
    "procedure.new": { name: "callsTest", path: join(workspace, "packages", "calls-a") },
    // The sink tools make no nested call. The host policy refuses this port before a connection.
    "sink.errors": { baseUrl: "http://127.0.0.1:9" },
    "sink.events": { baseUrl: "http://127.0.0.1:9", name: "alerts.uptime.*" },
    "sink.links": { baseUrl: "http://127.0.0.1:9" },
    "sink.logql": { baseUrl: "http://127.0.0.1:9", query: '{service="shop"}' },
    "sink.logs": { baseUrl: "http://127.0.0.1:9" },
    "sink.metrics": { baseUrl: "http://127.0.0.1:9" },
    "sink.names": { baseUrl: "http://127.0.0.1:9", of: "spans" },
    "sink.points": { baseUrl: "http://127.0.0.1:9", name: "nodejs.*" },
    "sink.promql": { baseUrl: "http://127.0.0.1:9", query: 'sum by (service) (rate(http_server_duration_count[5m]))' },
    "sink.services": { baseUrl: "http://127.0.0.1:9" },
    "sink.slo": { baseUrl: "http://127.0.0.1:9" },
    "sink.slowest": { baseUrl: "http://127.0.0.1:9" },
    "sink.stats": { baseUrl: "http://127.0.0.1:9" },
    "sink.trace": { baseUrl: "http://127.0.0.1:9", id: "0af7651916cd43dd8448eb211c80319c" },
    "sink.traces": { baseUrl: "http://127.0.0.1:9" },
    "vitest.coverage": cwd,
    "vitest.run": cwd,
    // The operations of the workflow builder: pure functions of a document, with no nested call
    "workflow.create": {},
    "workflow.check": { doc: flow },
    "workflow.outputChoices": { doc: flow, at: ["value", "jobs", "main", "value", "steps"] },
    "workflow.set": { doc: flow, at: ["value", "name"], value: "calls" },
    "workflow.setName": { doc: flow, name: "calls" },
    "workflow.setWorkspace": { doc: flow, workspace: "calls" },
    "workflow.addTrigger": { doc: flow, trigger: { type: ["trigger", "manual"], value: {} } },
    "workflow.addJob": { doc: flow, base: "test" },
    "workflow.removeJob": { doc: flow, job: "main" },
    "workflow.renameJob": { doc: flow, from: "main", to: "build" },
    "workflow.setNeed": { doc: flow, job: "main", need: "main", on: true },
    "workflow.addStep": { doc: flow, job: "main", step: { type: "step", value: { id: "first", do: { type: ["procedure", "json", "diff"], value: {} } } } },
    "workflow.addProcedureStep": { doc: flow, job: "main", procedure: "json.diff" },
    "workflow.moveStep": { doc: flow, job: "main", from: 0, to: 0 },
    "workflow.removeStep": { doc: flow, job: "main", index: 0 },
    "workflow.takeOutput": { doc: flow, at: ["value", "name"], label: "needs.main.outputs.value" },
  };
}

/** The fake answer of a nested call. `exists` chooses the answer of fs.exists, and of a read with `allowMissing`. */
function fake(key: string, input: { path?: string; allowMissing?: boolean } | undefined, exists: boolean): unknown {
  const path = input?.path ?? "";
  switch (key) {
    case "fs.exists":
      return exists ? { exists: true, stats: { size: 0, isFile: true, isDirectory: false } } : { exists: false };
    case "fs.read":
      if (input?.allowMissing === true && !exists) return { path, content: null, stats: null };
      return { path, content: '{"dependencies":["ts"]}', stats: { size: 22 } };
    case "fs.read.json":
      return { path, data: { name: "@mark1russell7/calls-a", version: "0.0.0", dependencies: {} } };
    case "fs.readdir":
      return { path, entries: [{ name: "calls-a", type: "directory" }] };
    case "fs.glob":
      return { matches: [] };
    case "fs.write":
      return { path, bytesWritten: 0 };
    case "fs.mkdir":
      return { path, created: true };
    case "shell.run":
      return { exitCode: 0, stdout: "", stderr: "", duration: 0 };
    case "git.status":
      return { branch: "main", ahead: 0, behind: 0, files: [], clean: true };
    case "git.remote":
      return { name: "origin", url: "https://example.invalid/calls.git" };
    default:
      return {};
  }
}

/** The nested calls that the tools made: "caller -> callee". */
async function recordNestedCalls(): Promise<Set<string>> {
  const edges = new Set<string>();
  const inputs = samples();
  for (const exists of [true, false]) {
    const recorder: Interceptor = async (invocation, next): Promise<ProcedureOutput<unknown>> => {
      if (invocation.depth === 0) return next();
      const from = invocation.parent ? pathToKey(invocation.parent.path) : "?";
      const to = pathToKey(invocation.path);
      edges.add(`${from} -> ${to}`);
      return { kind: "value", value: fake(to, invocation.input as { path?: string }, exists) };
    };
    for (const key of Object.keys(inputs).sort()) {
      const procedure = PROCEDURE_REGISTRY.get(key.split("#")[0]!.split("."));
      if (!procedure) continue;
      try {
        await outputValue(await invokeProcedure(procedure, inputs[key], { interceptors: [recorder] }));
      } catch {
        // A tool can fail on a fake answer or without its service: only its calls count
      }
    }
  }
  return edges;
}

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "mcp-calls-"));
  workspace = join(tmp, "workspace");
  mkdirSync(join(workspace, "packages", "calls-a", "src"), { recursive: true });
  writeFileSync(join(workspace, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n');
  writeFileSync(join(workspace, "package.json"), '{"name":"calls-root","private":true}\n');
  writeFileSync(join(workspace, "packages", "calls-a", "package.json"), '{"name":"@mark1russell7/calls-a","version":"0.0.0"}\n');
});

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

describe("the nested calls of the MCP tools (MCP-3)", () => {
  it("has a sample input for each tool of code", () => {
    const tools = PROCEDURE_REGISTRY.getAll().filter((procedure) => procedure.handler && expose(procedure.path));
    const missing = tools
      .filter((procedure) => !isDataDriven(procedure))
      .map((procedure) => pathToKey(procedure.path))
      .filter((key) => !(key in samples()));
    expect(missing).toEqual([]);
  });

  it("declares each call to a procedure that is not a tool", async () => {
    const edges = await recordNestedCalls();
    const undeclared = [...edges]
      .map((edge) => edge.split(" -> ") as [string, string])
      .filter(([, to]) => !expose(to.split(".")))
      .filter(([from, to]) => {
        const caller = PROCEDURE_REGISTRY.get(from.split("."));
        const calls = caller ? declaredCalls(caller) : undefined;
        return !(calls ?? []).some((entry) => callMatches(entry, to));
      })
      .map(([from, to]) => `${from} -> ${to}`)
      .sort();
    expect(undeclared).toEqual([]);
    // The test reaches the calls that matter: a docker tool runs docker through shell.run
    expect(edges.has("docker.ps -> shell.run")).toBe(true);
  }, 120_000);

  it("reaches exactly the procedures of reachable.snapshot.txt", () => {
    const expected = readFileSync(join(packageDir, "reachable.snapshot.txt"), "utf8").trim().split(/\r?\n/);
    const received = hiddenReach(PROCEDURE_REGISTRY.getAll(), expose).map((call) => `${call.from} -> ${call.to}`);
    expect(received).toEqual(expected);
  });

  it("never reaches a shell string or the mark CLI", () => {
    const reached = hiddenReach(PROCEDURE_REGISTRY.getAll(), expose).map((call) => call.to);
    expect(reached).not.toContain("shell.exec");
    expect(reached).not.toContain("cli.run");
  });
});
