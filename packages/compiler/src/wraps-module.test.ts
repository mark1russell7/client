/**
 * The procedures of the wraps gate, `compiler.wraps.check` and `compiler.wraps.generate`, and their telemetry.
 * A fake gate gives each result, so the tests need no TypeScript program. `wraps.test.ts` tests the real gate.
 *
 * - Each run is one client span and one point of the duration metric. A run that fails has `error.type` on both.
 * - Each run is one log record in the trace of its call, with the counts of the run.
 * - No span, point or record has the folder or the text of a problem.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport, pathToMethod, type ProcedureContext } from "@procedures/client/browser";
import { runWrapsCli } from "./wraps-cli.js";
import {
  createWrapsModule,
  NO_TYPESCRIPT,
  NO_TYPESCRIPT_CODE,
  registerWrapsProcedures,
  WRAPS_FAILED_CODE,
  WRAPS_RUN_EVENT,
  WRAPS_SCOPE,
  type WrapsCheckOutput,
  type WrapsGateLoad,
  type WrapsGenerateOutput,
  type WrapsInput,
} from "./wraps-module.js";

/** The folder and the problem of each run. No signal can have them. */
const FOLDER = "/srv/s3cr3t-folder";
const PROBLEM = "s3cr3t-problem of the package";

/** This function makes a load of a fake gate that gives `problems` for each run. */
function gateOf(problems: readonly string[], seen: unknown[] = []): WrapsGateLoad {
  return () =>
    Promise.resolve({
      checkWrap: (dir, options) => {
        seen.push([dir, options]);
        return problems;
      },
      writeWrap: () => ({ problems, removed: ["@demo/lib old"], coverage: { procedures: 3, functions: 4 } }),
    });
}

/** This function calls one procedure of the gate through a client in the process. */
function call<T>(name: "check" | "generate", load: WrapsGateLoad, input: WrapsInput = { dir: FOLDER }): Promise<T> {
  const client = new Client({ transport: new LocalTransport({ registry: createRegistry(createWrapsModule({ load })) }) });
  return client.call<WrapsInput, T>(pathToMethod(["compiler", "wraps", name]), input);
}

const missingPeer = (): Promise<never> =>
  Promise.reject(Object.assign(new Error("Cannot find package 'typescript-api'"), { code: "ERR_MODULE_NOT_FOUND" }));

describe("the procedures of the wraps gate", () => {
  it("gives the problems of a check, and ok for a check with none", async () => {
    const seen: unknown[] = [];
    expect(await call<WrapsCheckOutput>("check", gateOf([], seen), { dir: FOLDER, label: "packages/lib" })).toEqual({ ok: true, problems: [] });
    expect(await call<WrapsCheckOutput>("check", gateOf([PROBLEM], seen))).toEqual({ ok: false, problems: [PROBLEM] });
    expect(seen).toEqual([
      [FOLDER, { label: "packages/lib" }],
      [FOLDER, {}],
    ]);
  });

  it("takes the folder from the old field package too, and refuses an input with no folder or with two", async () => {
    const seen: unknown[] = [];
    await call("check", gateOf([], seen), { package: FOLDER });
    await call("check", gateOf([], seen), { dir: FOLDER, package: FOLDER });
    expect(seen).toEqual([[FOLDER, {}], [FOLDER, {}]]);
    await expect(call("check", gateOf([], seen), {})).rejects.toThrow("Give the package folder in the field dir.");
    await expect(call("check", gateOf([], seen), { dir: "/a", package: "/b" })).rejects.toThrow("two different folders");
    expect(seen).toHaveLength(2);
  });

  it("gives the removed entries and the coverage of a write", async () => {
    const rest = { removed: ["@demo/lib old"], coverage: { procedures: 3, functions: 4 } };
    expect(await call<WrapsGenerateOutput>("generate", gateOf([]))).toEqual({ ok: true, problems: [], ...rest });
    expect(await call<WrapsGenerateOutput>("generate", gateOf([PROBLEM]))).toEqual({ ok: false, problems: [PROBLEM], ...rest });
  });

  it("refuses an empty folder, and declares its effects and its rule under a root", async () => {
    await expect(call("check", gateOf([]), { dir: "" })).rejects.toThrow();
    const registry = createRegistry();
    registerWrapsProcedures(registry);
    const metadata = (name: string) => registry.get(["compiler", "wraps", name])?.metadata as { effects?: unknown; fsRoot?: { refuse?: string } };
    expect(metadata("check").effects).toEqual({ reads: ["fs"], writes: [] });
    expect(metadata("generate").effects).toEqual({ reads: ["fs"], writes: ["fs"], idempotent: true });
    for (const name of ["check", "generate"]) expect(metadata(name).fsRoot?.refuse, name).toContain("wrap.json");
  });

  it("gives the caller the message of an error of the gate, and one code", async () => {
    const load = (error: unknown): WrapsGateLoad => () => Promise.reject(error);
    await expect(call("check", load(new Error(`The file ${FOLDER}/wrap.json is not readable`)))).rejects.toMatchObject({
      code: WRAPS_FAILED_CODE,
      message: `The file ${FOLDER}/wrap.json is not readable`,
    });
    await expect(call("generate", load(Object.assign(new Error("No space"), { code: "ENOSPC" })))).rejects.toMatchObject({ code: "ENOSPC", message: "No space" });
  });

  it("gives the signal of the call to the gate, and the reason of an abort as it is", async () => {
    const reason = new Error("The caller stopped");
    const load: WrapsGateLoad = async () => ({
      checkWrap: async (_dir, { signal }) => {
        throw signal?.reason;
      },
      writeWrap: async (_dir, { signal }) => {
        throw signal?.reason;
      },
    });
    for (const procedure of createWrapsModule({ load }).procedures) {
      const context = { metadata: {}, path: procedure.path, signal: { aborted: true, reason } } as unknown as ProcedureContext;
      await expect(procedure.handler!({ dir: FOLDER }, context), procedure.path.join(".")).rejects.toBe(reason);
    }
  });

  it("gives an error with its code when typescript-api is not installed", async () => {
    await expect(call("check", missingPeer)).rejects.toMatchObject({ code: NO_TYPESCRIPT_CODE, message: NO_TYPESCRIPT });
  });
});

describe("the telemetry of a run", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterEach(() => capture.reset());

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  /** This function gives the signals of one command line, and holds that no signal has a folder or a problem. */
  async function signalsOf(command: "check" | "generate", load: WrapsGateLoad | undefined) {
    const code = await runWrapsCli([command, `--package=${FOLDER}`], { cwd: "/", load, out: () => undefined, err: () => undefined });
    const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    const logs = (await capture.logRecords()).filter((record) => record.eventName === WRAPS_RUN_EVENT);
    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration").map((point) => point.attributes);
    const text = JSON.stringify([
      spans.map((span) => [span.name, span.attributes, span.events, span.status]),
      logs.map((record) => [record.body, record.attributes]),
      points,
    ]);
    expect(text).not.toContain("s3cr3t");
    expect([spans.length, logs.length, points.length]).toEqual([1, 1, 1]);
    const [span, log, point] = [spans[0]!, logs[0]!, points[0]!];
    expect(span.name).toBe(`compiler.wraps.${command}`);
    expect(log.instrumentationScope.name).toBe(WRAPS_SCOPE);
    expect(log.attributes["rpc.method"]).toBe(`compiler.wraps.${command}`);
    // The record has the trace link of its call
    expect(log.spanContext?.traceId).toBe(span.spanContext().traceId);
    expect(point["rpc.method"]).toBe(`compiler.wraps.${command}`);
    return { code, span, log, point };
  }

  it("gives a span, a point and an INFO record for a pass", async () => {
    const { code, span, log, point } = await signalsOf("check", gateOf([]));
    expect(code).toBe(0);
    expect(span.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(log).toMatchObject({ severityText: "INFO", attributes: { "compiler.wraps.problems": 0 } });
    expect(point["error.type"]).toBeUndefined();
  });

  it("gives a WARN record with the counts for a gate that finds problems", async () => {
    const { code, log } = await signalsOf("generate", gateOf([PROBLEM, PROBLEM]));
    expect(code).toBe(1);
    expect(log).toMatchObject({ severityText: "WARN", attributes: { "compiler.wraps.problems": 2, "compiler.wraps.removed": 1 } });
  });

  it("gives one code and no folder in the signals of a folder with no wrap.json", async () => {
    // The real gate: its message names the folder
    const { code, span, log, point } = await signalsOf("check", undefined);
    expect(code).toBe(2);
    expect(span.status).toEqual({ code: SpanStatusCode.ERROR, message: WRAPS_FAILED_CODE });
    expect([span.attributes["error.type"], point["error.type"], log.attributes["error.type"]]).toEqual([WRAPS_FAILED_CODE, WRAPS_FAILED_CODE, WRAPS_FAILED_CODE]);
  }, 30_000);

  it("gives an error span, a point with error.type and an ERROR record for a gate that does not run", async () => {
    const { code, span, log, point } = await signalsOf("check", missingPeer);
    expect(code).toBe(2);
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect(point["error.type"]).toBe(NO_TYPESCRIPT_CODE);
    expect(log).toMatchObject({ severityText: "ERROR", attributes: { "error.type": NO_TYPESCRIPT_CODE } });
  });
});
