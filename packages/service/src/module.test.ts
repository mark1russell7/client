/**
 * The tests of `@procedures/service`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/service";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { serviceManifest, serviceModule } from "./module.js";

const registry = createRegistry(serviceModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["service", name], input, { registry }), ["service", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/service", () => {
  it("gives the same value as the function of the home", async () => {
    for (const code of [0, 1, 143]) expect(await call("isExitCode", { code })).toBe(home.isExitCode(code));
    const policy = { base: 100, factor: 2, cap: 1000, jitter: { kind: "none" } } as const;
    expect(await call("backoffProblems", { policy })).toEqual(asJson(home.backoffProblems(policy)));
    expect(await call("retryAfterDelay", { header: "2", now: 0 })).toBe(home.retryAfterDelay("2", 0));
    expect(await call("redact", { cause: "Bearer abc.def" })).toBe(home.redact("Bearer abc.def"));
    expect(await call("atLeast", { level: "warn", least: "info" })).toBe(true);
  });

  it("declares the draw of a random number and the write of a log as effects", () => {
    const effects = Object.fromEntries(serviceManifest.procedures.map((procedure) => [procedure.name, procedure.effects]));
    expect(effects["backoffDelay"]).toEqual({ reads: ["random"], writes: [] });
    expect(effects["logEvents"]).toEqual({ reads: [], writes: ["log"] });
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.option(fc.string(), { nil: null }), fc.nat(), fc.integer(), async (header, now, code) => {
        expect(await call("retryAfterDelay", { header, now })).toEqual(asJson(home.retryAfterDelay(header, now)));
        expect(await call("isExitCode", { code })).toBe(home.isExitCode(code));
      }),
      { seed: seedOf("service: generated inputs"), numRuns: 100 },
    );
  });

  it("takes units of a quota step by step, as the home does, with the record as data", async () => {
    const rule: home.QuotaRule = { limit: 3, reserve: 0, window: { kind: "rolling", span: 60_000, buckets: 6 } };
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.nat({ max: 90_000 }), fc.integer({ min: 0, max: 4 })), { maxLength: 6 }), async (takes) => {
        let instant = 1_797_847_200_000;
        let stored: unknown = null;
        for (const [wait, units] of takes) {
          instant += wait;
          const event = { type: "take", units } as const;
          const step = home.quotaStep(rule, stored, instant, event);
          expect(await call("quotaStep", { rule, stored, instant, event })).toEqual(asJson(step));
          stored = step.record;
        }
      }),
      { seed: seedOf("service: quota steps"), numRuns: 50 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["isExitCode", { code: "1" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(serviceManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...serviceManifest.procedures, ...serviceManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure of the root: 56 procedures, 17 exemptions", () => {
    expect(serviceManifest.procedures).toHaveLength(56);
    expect(serviceManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "consoleLogger",
      "embeddedProcess",
      "heartbeat",
      "keyedLimiter",
      "keyedQuota",
      "memoryQuotaStore",
      "memoryStore",
      "platformClock",
      "processPortOf",
      "queueDrain",
      "retrier",
      "retry",
      "service",
      "takeQuotas",
      "unrefClock",
      "watchdog",
      "workerLoop",
    ]);
    for (const procedure of serviceManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["service"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { cause: SECRET };
  const PATH = ["service", "redact"];
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await client.call<unknown, unknown>(pathToMethod(PATH), INPUT);
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "service.redact");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("service.redact");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
