/**
 * The root of bundle-mcp gives the lists of the tool surface (docs review DOC-6: before, the root
 * was `export {}`). Its register entry registers the procedures of the bundle. The root registers
 * nothing (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PROCEDURE_REGISTRY, jsonSchemaOf, surfaceRule, type AnyProcedure } from "@procedures/client";
import { proceduresWithoutText } from "@procedures/compiler";
import { cueManifest } from "@procedures/cue/module";
import { dagManifest } from "@procedures/dag/module";
import { sqliteManifest } from "@procedures/sqlite/module";
import { createWorkflowProcedures } from "@procedures/workflow";
import { mcpNamespaces, mcpExclude } from "./index.js";
import "./register.js";

/** The fields of the input, and of an object output, of a registered procedure with no description, as the MCP server lists them. */
function fieldsWithoutDescription(procedure: AnyProcedure): string[] {
  const missing = (schema: Record<string, unknown> | undefined, side: string): string[] => {
    if (schema === undefined || schema["type"] !== "object") return [];
    const properties = (schema["properties"] ?? {}) as Record<string, { description?: string }>;
    return Object.entries(properties)
      .filter(([, property]) => !property.description)
      .map(([name]) => `${side}.${name}`);
  };
  return [...missing(jsonSchemaOf(procedure.input), "input"), ...missing(jsonSchemaOf(procedure.output, { io: "output" }), "output")];
}

describe("bundle-mcp", () => {
  it("registers the procedures of the bundle from its register entry", () => {
    for (const key of ["lib.scan", "docker.ps", "mongo.documents.find", "vitest.run", "git.status", "fs.readdir", "dag.traverse", "sqlite.query"]) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
    }
  });

  it("gives the lists of the tool surface", () => {
    expect(mcpNamespaces).toContain("lib");
    expect(mcpNamespaces).not.toContain("git");
    expect(mcpExclude).toContain("vitest.watch");
  });

  it("registers json.mergeThreeWay, and does not give it as a tool", () => {
    expect(PROCEDURE_REGISTRY.get(["json", "mergeThreeWay"])?.handler).toBeDefined();
    expect(mcpExclude).toContain("json.mergeThreeWay");
  });

  it("exposes the sink namespace: reads of the OTLP sink that change nothing", () => {
    expect(mcpNamespaces).toContain("sink");
    for (const key of ["sink.slowest", "sink.errors", "sink.services", "sink.trace", "sink.stats", "sink.logql", "sink.promql"]) {
      const procedure = PROCEDURE_REGISTRY.get(key.split("."));
      expect(procedure?.handler, key).toBeDefined();
      expect(procedure?.metadata.effects?.writes, key).toEqual([]);
      expect(mcpExclude, key).not.toContain(key);
    }
    // These sink procedures are in the registry, but they are not tools. The note writes, the silence writes and the retire change the sink.
    for (const name of ["traceql", "stitchedTrace", "profiles", "flame", "flameSpans", "traceShape", "traceShapeRatchet", "alerts", "serviceGraph", "chartEvents", "coverage", "coverageFloors", "cardinality", "exemplars", "retiredServices", "retireService", "logsPage", "tracesPage", "addNote", "changeNote", "deleteNote", "addSilence", "endSilence"]) {
      expect(PROCEDURE_REGISTRY.get(["sink", name])?.handler, name).toBeDefined();
      expect(mcpExclude).toContain(`sink.${name}`);
    }
  });

  it("names each sink tool in the README, with their count", () => {
    const tools = PROCEDURE_REGISTRY.getAll()
      .map((procedure) => procedure.path.join("."))
      .filter((key) => key.startsWith("sink.") && !mcpExclude.includes(key))
      .map((key) => key.slice("sink.".length));
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const row = readme.split("\n").find((line) => line.startsWith("| `sink` |")) ?? "";
    const [, count, list = ""] = /^\| `sink` \| (\d+): ([^.]*)\./.exec(row) ?? [];
    expect([...list.matchAll(/`(\w+)`/g)].map((match) => match[1]).sort()).toEqual([...tools].sort());
    expect(Number(count)).toBe(tools.length);
  });

  it("exposes each operation of the workflow builder as a tool: create, the table OPERATIONS and check", () => {
    expect(mcpNamespaces).toContain("workflow");
    const keys = createWorkflowProcedures().map((procedure) => procedure.path.join("."));
    expect(keys).toEqual(expect.arrayContaining(["workflow.create", "workflow.addJob", "workflow.setNeed", "workflow.addStep", "workflow.outputChoices", "workflow.check"]));
    for (const key of keys) {
      const procedure = PROCEDURE_REGISTRY.get(key.split("."));
      expect(procedure?.handler, key).toBeDefined();
      // Each operation gives a new document and stores nothing
      expect(procedure?.metadata.effects?.destructive, key).toBe(false);
      expect(procedure?.metadata.effects?.writes, key).toEqual([]);
      expect(mcpExclude, key).not.toContain(key);
    }
    const registered = PROCEDURE_REGISTRY.getAll().map((procedure) => procedure.path.join(".")).filter((key) => key.startsWith("workflow."));
    expect(registered.sort()).toEqual([...keys].sort());
  });

  it("exposes six pnpm procedures: the commands that a lease can run, and three reads", () => {
    expect(mcpNamespaces).toContain("pnpm");
    for (const key of ["pnpm.install", "pnpm.add", "pnpm.remove", "pnpm.list", "pnpm.why", "pnpm.outdated"]) {
      const procedure = PROCEDURE_REGISTRY.get(key.split("."));
      expect(procedure?.handler, key).toBeDefined();
      // Each pnpm command can start a script of a package: no one of them is a tool of a read-only host
      expect(procedure?.metadata.effects?.writes, key).toEqual(["fs", "process"]);
      expect(mcpExclude, key).not.toContain(key);
    }
    // The other six are in the registry, but they are not tools
    const hidden = ["pnpm.exec", "pnpm.link", "pnpm.pack", "pnpm.run", "pnpm.store.path", "pnpm.update"];
    for (const key of hidden) expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
    expect(mcpExclude.filter((key) => key.startsWith("pnpm."))).toEqual(hidden);
    const all = PROCEDURE_REGISTRY.getAll().map((procedure) => procedure.path.join(".")).filter((key) => key.startsWith("pnpm."));
    expect(all).toHaveLength(12);
  });

  it("exposes the sqlite namespace, not the removed db names or dag", () => {
    expect(mcpNamespaces).toContain("sqlite");
    expect(mcpNamespaces).not.toContain("db");
    expect(mcpNamespaces).not.toContain("dag");
    expect(mcpExclude).toEqual(expect.arrayContaining(["sqlite.transaction", "sqlite.migrate", "sqlite.backup"]));
    expect(mcpExclude.filter((key) => key.startsWith("db."))).toEqual([]);
  });

  it("exposes the five hand-written cue procedures, and a generated one only with text for each field", () => {
    expect(mcpNamespaces).toContain("cue");
    for (const key of ["cue.init", "cue.add", "cue.remove", "cue.generate", "cue.validate"]) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
      expect(mcpExclude, key).not.toContain(key);
    }
    const generated = cueManifest.procedures.map((procedure) => procedure.path.join("."));
    expect(generated).toEqual(expect.arrayContaining(["cue.cueFiles", "cue.gitignoreText", "cue.readFeatures"]));
    const withoutText = new Set(proceduresWithoutText(cueManifest));
    for (const key of generated) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
      expect(mcpExclude.includes(key), key).toBe(withoutText.has(key));
    }
  });

  // The gate: a generated procedure is a tool only when the model can read the text of each field.
  // It reads the schemas of the registered procedures, so it does not trust the rule of the bundle.
  it("refuses a generated procedure in the tools when a field of its input or of its object output has no description", () => {
    const exposed = surfaceRule({ namespaces: mcpNamespaces, exclude: mcpExclude });
    const undescribed: string[] = [];
    for (const manifest of [cueManifest, sqliteManifest, dagManifest]) {
      for (const { path } of manifest.procedures) {
        if (!exposed([...path])) continue;
        const procedure = PROCEDURE_REGISTRY.get([...path]);
        expect(procedure?.handler, path.join(".")).toBeDefined();
        undescribed.push(...fieldsWithoutDescription(procedure!).map((field) => `${path.join(".")} ${field}`));
      }
    }
    expect(undescribed).toEqual([]);
  });

  it("exposes the handles and the generated sqlite procedures, not the ones that destroy data", () => {
    expect(mcpNamespaces).toContain("handle");
    for (const key of ["handle.list", "handle.close", "sqlite.openDatabase", "sqlite.tableColumns"]) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
      expect(mcpExclude, key).not.toContain(key);
    }
    expect(mcpExclude).toEqual(expect.arrayContaining(["sqlite.clearDatabase", "sqlite.snapshot", "sqlite.ensureProjection", "sqlite.quarantine"]));
    // The pins of impl-mcp-dev do not have them yet
    expect(mcpExclude).toEqual(expect.arrayContaining(["sqlite.checkIntegrityInBackground", "sqlite.hasNoopCheckpoint", "sqlite.setAutocheckpoint", "sqlite.statementFacts"]));
    expect(mcpExclude).toEqual(expect.arrayContaining(["sqlite.checkDatabases", "sqlite.copyDatabases", "sqlite.databaseFacts", "sqlite.databaseNames"]));
    // The five procedures of the thread of checkpoints are in the registry, and no tool comes from them
    const checkpoints = [["sqlite", "startCheckpointWorker"], ...["pause", "resume", "round", "startLog"].map((name) => ["sqlite", "checkpointWorker", name])];
    for (const path of checkpoints) expect(PROCEDURE_REGISTRY.get(path)?.handler, path.join(".")).toBeDefined();
    expect(mcpExclude).toEqual(expect.arrayContaining(checkpoints.map((path) => path.join("."))));
  });
});
