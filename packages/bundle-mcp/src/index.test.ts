/**
 * The root of bundle-mcp gives the lists of the tool surface (docs review DOC-6: before, the root
 * was `export {}`). Its register entry registers the procedures of the bundle. The root registers
 * nothing (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PROCEDURE_REGISTRY } from "@procedures/client";
import { createWorkflowProcedures } from "@procedures/workflow";
import { mcpNamespaces, mcpExclude } from "./index.js";
import "./register.js";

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

  it("exposes the sink namespace: reads of the OTLP sink that change nothing", () => {
    expect(mcpNamespaces).toContain("sink");
    for (const key of ["sink.slowest", "sink.errors", "sink.services", "sink.trace", "sink.stats", "sink.logql", "sink.promql"]) {
      const procedure = PROCEDURE_REGISTRY.get(key.split("."));
      expect(procedure?.handler, key).toBeDefined();
      expect(procedure?.metadata.effects?.writes, key).toEqual([]);
      expect(mcpExclude, key).not.toContain(key);
    }
    // These sink procedures are in the registry, but they are not tools. The note writes change the sink.
    for (const name of ["profiles", "flame", "traceShapeRatchet", "alerts", "serviceGraph", "chartEvents", "addNote", "changeNote", "deleteNote"]) {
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

  it("exposes the five hand-written cue procedures, not the generated ones", () => {
    expect(mcpNamespaces).toContain("cue");
    for (const key of ["cue.init", "cue.add", "cue.remove", "cue.generate", "cue.validate"]) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
      expect(mcpExclude, key).not.toContain(key);
    }
    const generated = PROCEDURE_REGISTRY.getAll()
      .map((procedure) => procedure.path.join("."))
      .filter((key) => key.startsWith("cue.") && !["cue.init", "cue.add", "cue.remove", "cue.generate", "cue.validate"].includes(key));
    expect(generated).toEqual(expect.arrayContaining(["cue.cueFiles", "cue.gitignoreText", "cue.readFeatures"]));
    for (const key of generated) expect(mcpExclude, key).toContain(key);
  });

  it("exposes the handles and the generated sqlite procedures, not the two that destroy data", () => {
    expect(mcpNamespaces).toContain("handle");
    for (const key of ["handle.list", "handle.close", "sqlite.openDatabase", "sqlite.tableColumns"]) {
      expect(PROCEDURE_REGISTRY.get(key.split("."))?.handler, key).toBeDefined();
      expect(mcpExclude, key).not.toContain(key);
    }
    expect(mcpExclude).toEqual(expect.arrayContaining(["sqlite.clearDatabase", "sqlite.snapshot"]));
  });
});
