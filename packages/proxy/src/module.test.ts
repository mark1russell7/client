/**
 * The tests of `@procedures/proxy`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/rigor-proxy";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { proxyManifest, proxyModule } from "./module.js";

const registry = createRegistry(proxyModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["proxy", name], input, { registry }), ["proxy", name])) as T;

/** The head of the home as the procedure gives it: its map of fields is a list of entries. */
const jsonHead = (head: home.HttpHead | undefined): unknown => (head === undefined ? null : { ...head, fields: [...head.fields] });

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/proxy", () => {
  it("gives the same value as the functions of the home, on the bytes of answerBytes", async () => {
    const answer = { status: 200, fields: { "retry-after": "2" }, body: "" };
    expect(await call("readHttpHead", { head: { answer } })).toEqual(jsonHead(home.readHttpHead(home.answerBytes(answer))));
    expect(await call("readHttpHead", { head: { answer } })).toMatchObject({ status: 200, fields: [["retry-after", "2"], ["content-length", "0"], ["connection", "close"]] });
    expect(await call("webSocketFrameLength", { bytes: { answer } })).toEqual(asJson(home.webSocketFrameLength(home.answerBytes(answer))));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 200, max: 599 }), fc.string(), async (status, body) => {
        const answer = { status, body };
        expect(await call("readHttpHead", { head: { answer } })).toEqual(jsonHead(home.readHttpHead(home.answerBytes(answer))));
      }),
      { seed: seedOf("proxy: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["readHttpHead", { head: {} }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(proxyManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...proxyManifest.procedures, ...proxyManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 2 procedures, 12 exemptions", () => {
    expect(proxyModule.procedures).toHaveLength(2);
    expect(proxyManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "answerBytes",
      "applierOf",
      "chunkFramer",
      "connectionOf",
      "encodeWebSocketFrame",
      "frameLinkOf",
      "httpFramers",
      "readWebSocketFrame",
      "splitBytes",
      "startFaultProxy",
      "tcpFramers",
      "webSocketFramer",
    ]);
    for (const procedure of proxyManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["proxy"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { head: { answer: { status: 200, body: SECRET } } };
  const PATH = ["proxy", "readHttpHead"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "proxy.readHttpHead");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("proxy.readHttpHead");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
