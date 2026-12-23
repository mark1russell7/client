/**
 * The spans of the databases of this package. Each procedure and each `SqliteStorage` opens SQLite with the trace of
 * `@mark1russell7/sqlite/otel`. Thus each statement has a CLIENT span under the active span. A span has the file name as the
 * name of the database, and it has no folder, no SQL text and no value.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry, type OwnSdkTelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { databaseName, MEMORY_PATH } from "./load.js";
import { sqliteModule } from "./module.js";
import { SqliteStorage } from "./storage.js";

let folder: string;
let capture: OwnSdkTelemetryCapture;
let unregister: () => void;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "sqlite-trace-private-"));
  capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  unregister();
  context.disable();
  await capture.shutdown();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const registry = createRegistry(sqliteModule);
const call = async (path: string, input: unknown): Promise<unknown> => outputValue(await invokePath(path.split("."), input, { registry }));

/** This function does the work under a span with the name `request`, and gives the spans of the statements. */
async function statementsOf(work: () => Promise<unknown>): Promise<{ statements: ReadableSpan[]; all: ReadableSpan[] }> {
  await trace.getTracer("test").startActiveSpan("request", async (span) => {
    try {
      await work();
    } finally {
      span.end();
    }
  });
  const all = [...(await capture.spans())];
  return { statements: all.filter((span) => span.attributes["db.system.name"] === "sqlite"), all };
}

/** This function checks that each span is a CLIENT span of the trace of the request, with no text of the call. */
function expectSafe(statements: readonly ReadableSpan[], all: readonly ReadableSpan[]): void {
  const request = all.find((span) => span.name === "request")!;
  expect(statements.length).toBeGreaterThan(0);
  for (const span of statements) {
    expect(span.kind).toBe(SpanKind.CLIENT);
    expect(span.spanContext().traceId).toBe(request.spanContext().traceId);
    expect(span.parentSpanContext).toBeDefined();
    expect(span.attributes["db.query.text"]).toBeUndefined();
    expect(JSON.stringify([span.name, span.attributes, span.events])).not.toMatch(/sqlite-trace-private|a secret value/);
  }
}

describe("the spans of the SQLite databases", () => {
  it("give a span to each statement of a procedure, with the file name as the database", async () => {
    const dbPath = join(folder, "app.db");
    const { statements, all } = await statementsOf(async () => {
      await call("logs.store", { dbPath, level: "info", message: "a secret value" });
      await call("logs.query", { dbPath });
    });
    expectSafe(statements, all);
    expect([...new Set(statements.map((span) => span.attributes["db.namespace"]))]).toEqual(["app.db"]);
    const operations = statements.map((span) => span.attributes["db.operation.name"]);
    expect(operations).toContain("INSERT");
    expect(operations).toContain("SELECT");
  });

  it("give a span to each statement of a storage, also before its first write makes the file", async () => {
    const path = join(folder, "items.db");
    const storage = new SqliteStorage<{ id: string; text: string }>({ path, table: "items" });
    const { statements, all } = await statementsOf(async () => {
      expect(await storage.getAll()).toEqual([]);
      expect(existsSync(path)).toBe(false);
      await storage.set("a", { id: "a", text: "a secret value" });
      expect(await storage.get("a")).toEqual({ id: "a", text: "a secret value" });
    });
    await storage.close();
    expectSafe(statements, all);
    expect([...new Set(statements.map((span) => span.attributes["db.namespace"]))]).toEqual(["items.db"]);
  });

  it("have a name with no folder", () => {
    expect(databaseName(MEMORY_PATH)).toBe("memory");
    expect(databaseName(join(folder, "app.db"))).toBe("app.db");
  });
});
