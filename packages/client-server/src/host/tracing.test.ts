/**
 * The spans of a procedures host: tracing is a default of `createProcedureHost()`.
 *
 * - One call of a `Client` of this process gives a `CLIENT` span and a `SERVER` span in one trace.
 *   The `SERVER` span is the child of the `CLIENT` span.
 * - The option `tracing: false` turns the `SERVER` span off.
 * - A policy with its own tracing interceptor gets no second `SERVER` span.
 * - A command of `@procedures/shell` in a handler is a child of the `SERVER` span. It has the
 *   program name and the exit code, and never an argument. The child gets `TRACEPARENT` of its span.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, createProcedure, createRegistry, hostPolicy, ms, seconds, tracingInterceptor, type ProcedureRegistry } from "@procedures/client";
import { COMMAND_SPAN_ATTRIBUTES, runCommand } from "@procedures/shell/command";
import { createProcedureHost, localFace, type ProcedureHostOptions } from "./index.js";

const READS = { reads: [], writes: [] };

/** The secret of the fixture. No span may hold it. */
const SECRET = "s3cr3t-fixture";

/** A Node program that prints its TRACEPARENT and its arguments as JSON */
const PRINT_ENV = "process.stdout.write(JSON.stringify({ traceparent: process.env.TRACEPARENT ?? null, argv: process.argv.slice(1) }));";

function registryOf(): ProcedureRegistry {
  return createRegistry({
    name: "host-tracing-test",
    procedures: [
      createProcedure()
        .path(["test", "echo"])
        .input(z.object({ text: z.string() }))
        .output(z.string())
        .meta({ effects: READS })
        .handler(async (input) => input.text)
        .build(),
      createProcedure()
        .path(["test", "command"])
        .input(z.object({}))
        .output(z.object({ exitCode: z.number(), stdout: z.string() }))
        .meta({ effects: READS })
        .handler(async () => {
          const result = await runCommand(process.execPath, { args: ["-e", PRINT_ENV, "--", `--token=${SECRET}`] });
          return { exitCode: result.exitCode, stdout: result.stdout };
        })
        .build(),
    ],
  });
}

/** A service with short stages, as in the test of the local face */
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

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  for (const life of lives.splice(0)) {
    await life.shutdown("the test ended");
    await life.done;
  }
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** A host with only the local face, under `run()`, and a client of the face */
async function runLocalHost(name: string, options: Partial<ProcedureHostOptions> = {}): Promise<Client> {
  const local = localFace();
  const host = createProcedureHost({ name, registry: registryOf(), faces: { local: local.face }, ...options });
  const life = await host.declare(serviceOf(name)).run({ process: fakeProcess() });
  lives.push(life);
  return new Client({ transport: local.transport, throwOnError: true });
}

const ofKind = (spans: readonly ReadableSpan[], kind: SpanKind): ReadableSpan[] => spans.filter((span) => span.kind === kind);

/** This function gives the text of each part of a span that an exporter sends. */
const exported = (span: ReadableSpan): string => JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, links: span.links, status: span.status });

describe("the tracing default of the host", () => {
  it("gives one call a CLIENT span and a SERVER span in one trace, parent and child", async () => {
    const client = await runLocalHost("traced");
    expect(await client.call({ service: "test", operation: "echo" }, { text: "hello" })).toBe("hello");
    const spans = await capture.spans();
    const [call] = ofKind(spans, SpanKind.CLIENT);
    const servers = ofKind(spans, SpanKind.SERVER);
    expect(ofKind(spans, SpanKind.CLIENT)).toHaveLength(1);
    expect(servers).toHaveLength(1);
    const server = servers[0]!;
    expect(server.name).toBe("test.echo");
    expect(server.spanContext().traceId).toBe(call!.spanContext().traceId);
    expect(server.parentSpanContext?.spanId).toBe(call!.spanContext().spanId);
    expect(server.attributes).toMatchObject({ "rpc.system.name": "procedures", "rpc.method": "test.echo" });
  });

  it("makes no SERVER span with the option tracing: false", async () => {
    const client = await runLocalHost("untraced", { tracing: false });
    expect(await client.call({ service: "test", operation: "echo" }, { text: "hello" })).toBe("hello");
    const spans = await capture.spans();
    expect(ofKind(spans, SpanKind.CLIENT)).toHaveLength(1);
    expect(ofKind(spans, SpanKind.SERVER)).toHaveLength(0);
  });

  it("adds no second SERVER span when the policy has its own tracing interceptor", async () => {
    const policy = hostPolicy({ interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
    const client = await runLocalHost("own-tracing", { policy });
    expect(await client.call({ service: "test", operation: "echo" }, { text: "hello" })).toBe("hello");
    expect(ofKind(await capture.spans(), SpanKind.SERVER)).toHaveLength(1);
  });

  it("adds its SERVER span when the tracing interceptor of the policy makes no API spans", async () => {
    const policy = hostPolicy({ interceptors: [tracingInterceptor({ onSpan: () => undefined, apiSpans: false })] });
    const client = await runLocalHost("log-tracing", { policy });
    expect(await client.call({ service: "test", operation: "echo" }, { text: "hello" })).toBe("hello");
    expect(ofKind(await capture.spans(), SpanKind.SERVER)).toHaveLength(1);
  });
});

describe("a shell command in a handler of the host", () => {
  it("is a child of the SERVER span, with the program name and the exit code, and its child gets TRACEPARENT", async () => {
    const client = await runLocalHost("command");
    const result = (await client.call({ service: "test", operation: "command" }, {})) as { exitCode: number; stdout: string };
    expect(result.exitCode).toBe(0);
    const printed = JSON.parse(result.stdout) as { traceparent: string | null; argv: string[] };
    // The child got the secret, so the check of the spans is not empty
    expect(printed.argv).toContain(`--token=${SECRET}`);

    const spans = await capture.spans();
    const [server] = ofKind(spans, SpanKind.SERVER);
    const commands = spans.filter((span) => span.attributes[COMMAND_SPAN_ATTRIBUTES.executableName] !== undefined);
    expect(commands).toHaveLength(1);
    const command = commands[0]!;
    expect(command.parentSpanContext?.spanId).toBe(server!.spanContext().spanId);
    expect(command.spanContext().traceId).toBe(server!.spanContext().traceId);
    expect(command.attributes[COMMAND_SPAN_ATTRIBUTES.executableName]).toBe(command.name);
    expect(command.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(0);
    expect(printed.traceparent).toBe(`00-${command.spanContext().traceId}-${command.spanContext().spanId}-01`);

    // No span of the call holds the secret: not the client, not the host, not the command
    expect(spans.length).toBeGreaterThanOrEqual(3);
    for (const span of spans) expect(exported(span)).not.toContain(SECRET);
  });
});
