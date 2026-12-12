/**
 * The `traceparent` of a call to the host, in a process with an SDK and no registered propagator.
 *
 * The SDK is the capture of rigor-testkit with its own providers. It registers no propagator, and the
 * runner of the service then starts no context of its own. Before the W3C fallback of
 * `@procedures/client`, each call of the host started a new trace in such a process.
 *
 * - On HTTP and WebSocket, the `SERVER` span of a call with a `traceparent` is a child of it, with its `tracestate`.
 * - A call of a `Client` gets a `CLIENT` span in the trace of its `traceparent`, and the `SERVER` span is a child of it.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { propagation, SpanKind } from "@opentelemetry/api";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, HttpTransport, WebSocketTransport, createProcedure, createRegistry, ms, pathToMethod, seconds, type ProcedureRegistry, type Transport } from "@procedures/client";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "./index.js";

const READS = { reads: [], writes: [] };

/** The trace context of the caller: the example of W3C Trace Context, with a trace state */
const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const SPAN_ID = "00f067aa0ba902b7";
const TRACEPARENT = `00-${TRACE_ID}-${SPAN_ID}-01`;
const TRACESTATE = "vendor=opaque";

function registryOf(): ProcedureRegistry {
  return createRegistry({
    name: "host-traceparent-test",
    procedures: [
      createProcedure()
        .path(["test", "echo"])
        .input(z.object({ text: z.string() }))
        .output(z.string())
        .meta({ effects: READS })
        .handler(async (input) => input.text)
        .build(),
    ],
  });
}

/** A service with short stages, as in the other tests of the host */
function serviceOf(name: string): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("stop intake", ms(200))
    .phase("drain", ms(1000))
    .phase("close transports", ms(200))
    .phase("stop the poller", ms(100))
    .cooperativeWindow(ms(1000))
    .cooperativeFloor("none")
    .onRepeatSignal("ignore");
}

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
const lives: Lifecycle[] = [];
const transports: Transport[] = [];

beforeAll(() => {
  unregister = capture.register();
});

afterEach(async () => {
  for (const transport of transports.splice(0)) await (transport as { close?: () => Promise<void> | void }).close?.();
  for (const life of lives.splice(0)) {
    await life.shutdown("the test ended");
    await life.done;
  }
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
});

type Face = "http" | "websocket";

/** A host with the HTTP and WebSocket faces on one listener, under `run()`. It gives the address of a face. */
async function runHost(name: string): Promise<(face: Face) => string> {
  const host = createProcedureHost({ name, registry: registryOf(), faces: { http: true, ws: true }, listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }] });
  lives.push(await host.declare(serviceOf(name)).run({ process: fakeProcess() }));
  return (face) => host.info.endpoints().find((endpoint) => endpoint.type === face)!.address;
}

/** This function makes a transport of a face. The test closes it at its end. */
function transportOf(face: Face, address: string): Transport {
  const transport = face === "http" ? new HttpTransport({ baseUrl: address }) : new WebSocketTransport({ url: address, heartbeat: { enabled: false }, reconnect: { enabled: false } });
  transports.push(transport);
  return transport;
}

/** This function sends one call with a `traceparent` and a `tracestate` on `face`, with no client span. */
async function sendRaw(face: Face, address: string): Promise<void> {
  if (face === "http") {
    const response = await fetch(`${address}/test/echo`, {
      method: "POST",
      headers: { "content-type": "application/json", traceparent: TRACEPARENT, tracestate: TRACESTATE },
      body: JSON.stringify({ text: "hi" }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toBe("hi");
    return;
  }
  const items = [];
  const message = { id: "raw-1", method: pathToMethod(["test", "echo"]), payload: { text: "hi" }, metadata: { traceparent: TRACEPARENT, tracestate: TRACESTATE } };
  for await (const item of transportOf(face, address).send(message)) items.push(item);
  expect(items.at(-1)?.status.type).toBe("success");
}

const ofKind = (spans: readonly ReadableSpan[], kind: SpanKind): ReadableSpan[] => spans.filter((span) => span.kind === kind);

describe("a call with a traceparent, with an SDK and no registered propagator", () => {
  it.each<Face>(["http", "websocket"])("gets a SERVER span that is a child of the traceparent, on %s", async (face) => {
    const address = await runHost(`raw-${face}`);
    // The setup has the defect of the issue: an SDK, and no registered propagator
    expect(propagation.fields()).toEqual([]);
    await sendRaw(face, address(face));
    const servers = ofKind(await capture.spans(), SpanKind.SERVER);
    expect(servers).toHaveLength(1);
    const server = servers[0]!;
    expect(server.spanContext().traceId).toBe(TRACE_ID);
    expect(server.parentSpanContext?.spanId).toBe(SPAN_ID);
    expect(server.parentSpanContext?.isRemote).toBe(true);
    expect(server.spanContext().traceState?.serialize()).toBe(TRACESTATE);
  });

  it.each<Face>(["http", "websocket"])("a call of a Client on %s: the CLIENT span is in the trace of the traceparent, and the SERVER span is its child", async (face) => {
    const address = await runHost(`client-${face}`);
    const client = new Client({ transport: transportOf(face, address(face)), throwOnError: true });
    expect(await client.call({ service: "test", operation: "echo" }, { text: "hi" }, { traceparent: TRACEPARENT })).toBe("hi");
    const spans = await capture.spans();
    const calls = ofKind(spans, SpanKind.CLIENT);
    const servers = ofKind(spans, SpanKind.SERVER);
    expect(calls).toHaveLength(1);
    expect(servers).toHaveLength(1);
    const call = calls[0]!;
    const server = servers[0]!;
    expect(call.spanContext().traceId).toBe(TRACE_ID);
    expect(call.parentSpanContext?.spanId).toBe(SPAN_ID);
    expect(server.spanContext().traceId).toBe(TRACE_ID);
    expect(server.parentSpanContext?.spanId).toBe(call.spanContext().spanId);
  });
});
