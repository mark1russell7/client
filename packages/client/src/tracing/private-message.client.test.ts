/**
 * The telemetry of a call whose error has a private message (`withPrivateMessage`). The caller gets the message.
 * Each span, each log record and each point of the call gets the code of the error in its place.
 */

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client } from "../client/client.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { logAttributes, recordLine } from "../diagnostics.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor, type InvocationSpan } from "../procedures/interceptors.js";
import { IDEMPOTENCY_KEY_METADATA } from "../procedures/idempotency.js";
import { withPrivateMessage } from "../private-message.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { pathToMethod } from "../server/method.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const failure = (): unknown => withPrivateMessage(Object.assign(new Error(`open '/home/${SECRET}'`), { code: "ENOENT" }));

const base = (name: string) => createProcedure().path(["test", name]).input(z.object({}));
const registry = createRegistry({
  name: "private-message",
  procedures: [
    base("fails")
      .output(z.number())
      .meta({ effects: { reads: [], writes: ["test"] } })
      .handler(async () => {
        throw failure();
      })
      .build(),
    base("streams")
      .output(z.number())
      .handler(async function* () {
        yield 1;
        throw failure();
      } as never)
      .build(),
    // A caller of the procedure that repeats the message in its own error
    base("outer")
      .output(z.number())
      .meta({ calls: ["test.fails"] })
      .handler(async (_input, ctx) => {
        try {
          return (await ctx.client.call(["test", "fails"], {})) as number;
        } catch (cause) {
          throw new Error(`The step failed: ${(cause as Error).message}`, { cause });
        }
      })
      .build(),
  ],
});

const capture = captureTelemetry();
const unregister = capture.register();
beforeEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** All the telemetry as text, and the spans of the kind `kind` */
async function exported(): Promise<{ text: string; kinds: SpanKind[] }> {
  const spans = await capture.spans();
  const records = await capture.logRecords();
  const text = JSON.stringify({
    spans: spans.map(({ name, attributes, events, status }) => ({ name, attributes, events, status })),
    records: records.map(({ body, attributes }) => ({ body, attributes })),
    points: await capture.metricPoints(),
  });
  return { text, kinds: spans.map((span) => span.kind) };
}

/** A client over a server in the process, and the spans that the interceptor of the server gives */
async function served(): Promise<{ client: Client; spans: InvocationSpan[]; stop: () => Promise<void> }> {
  const spans: InvocationSpan[] = [];
  const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: (span) => void spans.push(span) })] });
  server.registerFromRegistry();
  await server.start();
  const transport: Transport = {
    name: "bridge",
    async *send<TReq, TRes>(message: Message<TReq>): AsyncGenerator<ResponseItem<TRes>> {
      const { id, status, payload, metadata } = await server.handle({ id: message.id, method: message.method, payload: message.payload, metadata: { ...message.metadata } });
      yield { id, status, payload: payload as TRes, metadata: metadata ?? {} };
    },
    close: async () => undefined,
  };
  return { client: new Client({ transport }), spans, stop: () => server.stop() };
}

describe("the telemetry of an error with a private message", () => {
  it.each(["fails", "outer"])("has the code and not the message in the spans of the caller and of the server, for %s", async (operation) => {
    const { client, spans, stop } = await served();
    await expect(client.call(pathToMethod(["test", operation]), {})).rejects.toThrow(SECRET);
    await stop();
    const { text, kinds } = await exported();
    expect(kinds).toEqual(expect.arrayContaining([SpanKind.CLIENT, SpanKind.SERVER]));
    expect(text).toContain("ENOENT");
    expect(text).not.toContain(SECRET);
    expect(spans.length).toBeGreaterThan(0);
    for (const span of spans) expect(span).toMatchObject({ status: "error", error: expect.not.stringContaining(SECRET) });
  });

  it("has no message in the span of a repeat that gets the kept error", async () => {
    const { client, stop } = await served();
    const call = () => client.call(pathToMethod(["test", "fails"]), {}, { metadata: { [IDEMPOTENCY_KEY_METADATA]: "k" } });
    await expect(call()).rejects.toThrow(SECRET);
    await expect(call()).rejects.toThrow(SECRET);
    await stop();
    const { text } = await exported();
    expect(text).toContain("idempotency.hits");
    expect(text).not.toContain(SECRET);
  });

  it.each(["fails", "streams"])("has no message in the span of a call in the process, for %s", async (operation) => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await expect((async () => {
      for await (const _item of client.stream(pathToMethod(["test", operation]), {}));
    })()).rejects.toThrow(SECRET);
    const { text, kinds } = await exported();
    expect(kinds).toContain(SpanKind.CLIENT);
    expect(text).toContain("ENOENT");
    expect(text).not.toContain(SECRET);
  });

  it("has no message in a log record, as the error of the line and as another field", async () => {
    recordLine("error", "A handler failed", { error: failure(), other: failure() });
    const { text } = await exported();
    expect(text).toContain("A handler failed");
    expect(text).toContain("ENOENT");
    expect(text).not.toContain(SECRET);
    expect(logAttributes({ other: failure() })).toEqual({ "procedure.log.other": "Error: ENOENT" });
  });
});
