/**
 * These tests examine `conventions.fixRepository`, the repair of a repository as a procedure. The report is plain JSON,
 * and a dry run writes nothing. The span of the call has a span for each rule and an error record for a failed rule.
 */

import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import type { FixReport } from "@mark1russell7/conventions";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { conventionsModule } from "./module.js";

const client = new Client({ transport: new LocalTransport({ registry: createRegistry(conventionsModule) }), throwOnError: true });
const fix = (input: unknown): Promise<FixReport> => client.call(pathToMethod(["conventions", "fixRepository"]), input);

const folders: string[] = [];
const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  // A program gets this context from otel-ts. The test sets it, so that a span has the span of its caller.
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
beforeEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

/** This function makes a pnpm repository with no settings of the trust policy. The rule `trust-policy` writes them. */
function repository(): string {
  const folder = mkdtempSync(join(tmpdir(), "procedures-conventions-fix-"));
  folders.push(folder);
  writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "one", private: true }));
  writeFileSync(join(folder, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  return folder;
}

const RULES = ["pinned-git-deps", "trust-policy"];
const FILE = "pnpm-workspace.yaml";

describe("conventions.fixRepository", () => {
  it("names the files of a fix in a dry run, and then writes them", async () => {
    const folder = repository();
    const dry = await fix({ folder, options: { only: RULES, dryRun: true } });
    expect(dry).toMatchObject({ dryRun: true, changed: [FILE], failed: true });
    expect(() => readFileSync(join(folder, FILE), "utf8")).toThrow(/ENOENT/);

    const report = await fix({ folder, options: { only: RULES } });
    expect(report).toMatchObject({ dryRun: false, changed: [FILE] });
    expect(report.rules.find(({ id }) => id === "trust-policy")).toMatchObject({ status: "pass", breaks: [] });
    expect(readFileSync(join(folder, FILE), "utf8")).toContain("trustPolicy: no-downgrade");
  });

  it("gives a span for each rule in the span of the call, and an error record for a rule that throws", async () => {
    const folder = repository();
    // The folder of the target does not exist, so the write of the rule fails
    symlinkSync(join(folder, "missing", FILE), join(folder, FILE));
    const report = await fix({ folder, options: { only: RULES } });
    expect(report.rules.find(({ id }) => id === "trust-policy")?.status).toBe("error");

    const spans = await capture.spans();
    const call = spans.find((span) => span.name === "conventions.fixRepository");
    const rules = spans.filter((span) => span.attributes["conventions.rule.id"] !== undefined);
    expect(rules.map((span) => span.name).sort()).toEqual(RULES.map((id) => `conventions.fix ${id}`));
    for (const span of rules) expect(span.spanContext().traceId).toBe(call?.spanContext().traceId);
    const failed = rules.find((span) => span.name === "conventions.fix trust-policy");
    expect(failed?.status.code).toBe(SpanStatusCode.ERROR);

    const [record, ...more] = await capture.logRecords();
    expect(more).toEqual([]);
    expect(record?.attributes["conventions.rule.id"]).toBe("trust-policy");
    expect(record?.spanContext?.spanId).toBe(failed?.spanContext().spanId);
  });
});
