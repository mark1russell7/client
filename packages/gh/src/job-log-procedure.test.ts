/**
 * The procedure `gh.run.log` on the recorded log of a red job: its answer, its span, and a read that fails.
 */
import { readFileSync } from "node:fs";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry } from "@procedures/client";
import { captureCall } from "@procedures/client/testing";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ghModule } from "./module.js";
import type { GhRunLogOutput } from "./types.js";

const { answer, job } = (JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as { readonly jobLog: { readonly answer: string; readonly job: number } }).jobLog;

const capture = captureTelemetry();

/** This function calls `gh.run.log` with a fake shell that gives one result, and gives the telemetry of the call. */
const read = (result: FakeShellResult) => captureCall(capture, createRegistry(fakeShell(() => result).module, ghModule), ["gh", "run", "log"], { job, limit: 2 });

describe("gh.run.log", () => {
  let stop: () => void;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    stop = capture.register();
  });
  afterAll(async () => {
    stop();
    await capture.shutdown();
    context.disable();
  });

  it("gives the error line of a red job with its step", async () => {
    const { steps, errors, lines } = (await read({ stdout: answer })).output as GhRunLogOutput;
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ step: 7, marked: true, at: "2026-12-29T06:52:36.6844495Z" });
    expect(steps[errors[0]!.step]?.title).toBe('node "$CHECK"');
    expect(lines).toHaveLength(2);
  });

  it("keeps the line that GitHub marked when a log has more than 20 error lines, and gives their count", async () => {
    const noisy = Array.from({ length: 25 }, (_, index) => `Error: case ${index} is a good test`);
    const { output, spans } = await read({ stdout: [...noisy, "##[error]Expected 2 packages, and the job found 3."].join("\n") });
    const { errors, errorTotal } = output as GhRunLogOutput;
    expect(errorTotal).toBe(26);
    expect(errors.map(({ text }) => text)).toEqual([...noisy.slice(0, 19), "Expected 2 packages, and the job found 3."]);
    expect(spans.find((each) => each.name === "gh.run.log")?.attributes["gh.log.errors"]).toBe(26);
  });

  it("has a span with the counts of the log and no text of it, and the span of the command is below it", async () => {
    const { spans, exported } = await read({ stdout: answer });
    const span = spans.find((each) => each.name === "gh.run.log");
    expect(span?.attributes).toMatchObject({ "gh.log.lines": 422, "gh.log.steps": 10, "gh.log.errors": 1 });
    expect(spans.some((each) => each.parentSpanContext?.spanId === span?.spanContext().spanId)).toBe(true);
    expect(exported).not.toContain("These published packages");
  });

  it("has a failed span and a failed point, and no counts, for a read that fails", async () => {
    const { error, spans, points } = await read({ exitCode: 1, stderr: "gh: Not Found (HTTP 404)" });
    expect(String(error)).toContain("HTTP 404");
    const span = spans.find((each) => each.name === "gh.run.log");
    expect(span?.attributes["error.type"]).toBeDefined();
    expect(span?.attributes).not.toHaveProperty(["gh.log.lines"]);
    expect(points.filter((point) => point.attributes["rpc.method"] === "gh.run.log").map((point) => point.attributes["error.type"])).toContain(span?.attributes["error.type"]);
  });
});
