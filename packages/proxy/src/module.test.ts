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

/**
 * The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. Bytes
 * are a list of integers from 0 to 255.
 */
const asJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (_key, item: unknown) => (item instanceof Uint8Array ? [...item] : item))) as unknown;

/** The bytes of a list of integers, as the loader gives them to the home. */
const bytesOf = (list: unknown): Uint8Array => Uint8Array.from(list as number[]);

describe("@procedures/proxy", () => {
  it("gives the same value as the functions of the home, on the bytes of answerBytes", async () => {
    const answer = { status: 200, fields: { "retry-after": "2" }, body: "" };
    // Bytes are a list of integers from 0 to 255 in an output and in an input
    const bytes = await call<number[]>("answerBytes", { answer });
    expect(bytes).toEqual([...home.answerBytes(answer)]);
    expect(await call("readHttpHead", { head: bytes })).toEqual(jsonHead(home.readHttpHead(home.answerBytes(answer))));
    expect(await call("readHttpHead", { head: bytes })).toMatchObject({ status: 200, fields: [["retry-after", "2"], ["content-length", "0"], ["connection", "close"]] });
    expect(await call("webSocketFrameLength", { bytes })).toEqual(asJson(home.webSocketFrameLength(home.answerBytes(answer))));
  });

  it("writes and reads a WebSocket frame with a mask, and splits bytes", async () => {
    const frame = { opcode: 2, mask: [1, 2, 3, 4], payload: [0, 127, 128, 255] };
    const encoded = await call<number[]>("encodeWebSocketFrame", { input: frame });
    expect(encoded).toEqual([...home.encodeWebSocketFrame({ opcode: 2, mask: bytesOf(frame.mask), payload: bytesOf(frame.payload) })]);
    expect(await call("readWebSocketFrame", { bytes: encoded })).toEqual({ frame: { fin: true, rsv: 0, ...frame }, length: encoded.length });
    expect(await call("readWebSocketFrame", { bytes: encoded.slice(0, 2) })).toBeNull();
    expect(await call("splitBytes", { bytes: [1, 2, 3, 4, 5], pieces: 2 })).toEqual(asJson(home.splitBytes(bytesOf([1, 2, 3, 4, 5]), 2)));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 200, max: 599 }), fc.string(), async (status, body) => {
        const answer = { status, body };
        const bytes = await call<number[]>("answerBytes", { answer });
        expect(bytes).toEqual([...home.answerBytes(answer)]);
        expect(await call("readHttpHead", { head: bytes })).toEqual(jsonHead(home.readHttpHead(home.answerBytes(answer))));
      }),
      { seed: seedOf("proxy: generated inputs"), numRuns: 100 },
    );
  });

  it("gives back each frame that it writes, and the bytes of each split (property)", async () => {
    const bytes = fc.uint8Array({ maxLength: 300 });
    const frames = fc.record({
      opcode: fc.integer({ min: 0, max: 15 }),
      rsv: fc.integer({ min: 0, max: 7 }),
      fin: fc.boolean(),
      mask: fc.option(fc.uint8Array({ minLength: 4, maxLength: 4 }), { nil: undefined }),
      payload: bytes,
    });
    await fc.assert(
      fc.asyncProperty(frames, async (frame) => {
        const input = asJson(frame) as Record<string, unknown>;
        const encoded = await call<number[]>("encodeWebSocketFrame", { input });
        expect(encoded).toEqual([...home.encodeWebSocketFrame(frame)]);
        const read = await call<{ frame: Record<string, unknown>; length: number }>("readWebSocketFrame", { bytes: encoded });
        expect(read).toEqual(asJson(home.readWebSocketFrame(bytesOf(encoded))));
        // A frame with no mask has no property mask in JSON
        expect(read).toEqual({ frame: input, length: encoded.length });
      }),
      { seed: seedOf("proxy: frames"), numRuns: 100 },
    );
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 64 }), fc.integer({ min: 1, max: 8 }), async (value, pieces) => {
        const parts = await call<number[][]>("splitBytes", { bytes: [...value], pieces });
        expect(parts).toEqual(asJson(home.splitBytes(value, pieces)));
        expect(parts.flat()).toEqual([...value]);
      }),
      { seed: seedOf("proxy: splits"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    await expect(call("readHttpHead", { head: {} })).rejects.toThrow();
    // A byte is an integer from 0 to 255: a Uint8Array would change another number
    await expect(call("readHttpHead", { head: [256] })).rejects.toThrow();
    await expect(call("splitBytes", { bytes: [-1], pieces: 1 })).rejects.toThrow();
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

  it("keeps each procedure: 6 procedures, 9 exemptions", () => {
    expect(proxyModule.procedures).toHaveLength(6);
    expect(proxyManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "applierOf",
      "chunkFramer",
      "connectionOf",
      "frameLinkOf",
      "httpFramers",
      "resetSocket",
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
  const INPUT = { head: [...home.answerBytes({ status: 200, body: SECRET })] };
  /** The bytes of the ASCII text, as a span would hold the list of the input. */
  const SECRET_BYTES = [...SECRET].map((character) => character.charCodeAt(0)).join(",");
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
      const text = JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status });
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain(SECRET_BYTES);
    }
  });
});
