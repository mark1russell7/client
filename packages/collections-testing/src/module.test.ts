/**
 * The tests of `@procedures/collections-testing`. Each procedure gives the value of the function of
 * the home on the same input, and a check that fails gives the message of the home. The property
 * tests take their seeds from `rigor-generators`, so each run checks the same cases. The telemetry
 * test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/collections/testing";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { collectionsTestingManifest, collectionsTestingModule } from "./module.js";

const registry = createRegistry(collectionsTestingModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["collections", "testing", name], input, { registry }), ["collections", "testing", name])) as T;

/** The number of runs of each property. */
const RUNS = 80;

/** A JSON value in its wire form: the form that a call over HTTP, WebSocket or MCP gives. */
const json = fc.jsonValue({ maxDepth: 3 }).map((value) => JSON.parse(JSON.stringify(value)) as unknown);

/** The message of the error of a check of the home, or undefined when the check holds. */
function messageOf(check: () => void): string | undefined {
  try {
    check();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

describe("@procedures/collections-testing", () => {
  it("compares two JSON values as the home compares them", async () => {
    await fc.assert(
      fc.asyncProperty(json, json, async (actual, expected) => {
        expect(await call("deepEqual", { actual, expected })).toBe(home.deepEqual(actual, expected));
        expect(await call("deepEqual", { actual, expected: actual })).toBe(true);
        expect(await call("show", { value: actual })).toBe(home.show(actual));
      }),
      { seed: seedOf("collections-testing: deepEqual"), numRuns: RUNS },
    );
  });

  it("gives the order of the keys no weight, and the order of the items of an array weight", async () => {
    expect(await call("deepEqual", { actual: { a: 1, b: [1, 2] }, expected: { b: [1, 2], a: 1 } })).toBe(true);
    expect(await call("deepEqual", { actual: [1, 2], expected: [2, 1] })).toBe(false);
  });

  it("passes a check that holds, and fails a check that does not hold with the message of the home", async () => {
    await fc.assert(
      fc.asyncProperty(json, json, fc.boolean(), async (actual, expected, condition) => {
        const what = "the value of a test";
        const sameMessage = messageOf(() => home.same(actual, expected, what));
        if (sameMessage === undefined) await call("same", { actual, expected, what });
        else await expect(call("same", { actual, expected, what })).rejects.toThrow(sameMessage);
        const holdsMessage = messageOf(() => home.holds(condition, what));
        if (holdsMessage === undefined) await call("holds", { condition, what });
        else await expect(call("holds", { condition, what })).rejects.toThrow(holdsMessage);
      }),
      { seed: seedOf("collections-testing: checks"), numRuns: RUNS },
    );
  });

  it("names each procedure in the namespace collections.testing, with no effect", () => {
    expect(collectionsTestingManifest.entry).toBe("./testing");
    for (const procedure of collectionsTestingManifest.procedures) {
      expect(procedure.path.slice(0, 2)).toEqual(["collections", "testing"]);
      expect(procedure.effects ?? { reads: [], writes: [] }).toEqual({ reads: [], writes: [] });
    }
    expect(collectionsTestingManifest.procedures.map(({ name }) => name).sort()).toEqual(expect.arrayContaining(["deepEqual", "holds", "same", "show"]));
  });
});

describe("the telemetry of a call", () => {
  /** A string of the input. The test checks that no span holds it. */
  const SECRET = "secret-7919123";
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

  it("gives one server span for each call, with the RPC attributes and no value of the input", async () => {
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    const traced = async (name: string, input: unknown): Promise<unknown> =>
      outputValue(await invokePath(["collections", "testing", name], input, { registry, interceptors }));
    expect(await traced("deepEqual", { actual: { key: SECRET }, expected: { key: SECRET } })).toBe(true);
    expect(await traced("show", { value: [SECRET] })).toBe(home.show([SECRET]));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER);
    for (const name of ["deepEqual", "show"]) {
      const named = spans.filter((span) => span.name === `collections.testing.${name}`);
      expect(named).toHaveLength(1);
      expect(named[0]?.attributes["rpc.method"]).toBe(`collections.testing.${name}`);
      expect(named[0]?.attributes["rpc.system.name"]).toBe("procedures");
    }
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
