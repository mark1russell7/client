/**
 * shell.parse through a client: its result, its effects, a root of the host and its telemetry.
 * `command/parse.test.ts` tests the reader against a real shell.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { confineToRoot } from "@procedures/fs/module";
import { shellModule } from "../../module.js";
import type { ShellParseInput, ShellParseOutput } from "../../types.js";

const parse = (command: string, registry = createRegistry(shellModule)): Promise<ShellParseOutput> =>
  new Client(new LocalTransport({ registry })).call<ShellParseInput, ShellParseOutput>({ service: "shell", operation: "parse" }, { command });

describe("shell.parse", () => {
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

  it("gives the words, or the reason for no words", async () => {
    expect(await parse("tsc -b && node 'a b.js'")).toEqual({ read: true, commands: [["tsc", "-b"], ["node", "a b.js"]] });
    expect(await parse("a | b")).toMatchObject({ read: false, reason: "operator", at: 2 });
  });

  it("declares no effect, and runs under a root of the host", async () => {
    const registry = createRegistry(shellModule);
    expect(registry.get(["shell", "parse"])?.metadata).toMatchObject({ effects: { reads: [], writes: [] } });
    confineToRoot(registry, process.cwd());
    expect(await parse("a b", registry)).toEqual({ read: true, commands: [["a", "b"]] });
  });

  it("gives one client span and one duration point for a call, with no part of the line", async () => {
    await capture.reset();
    await parse("curl -H s3cr3t-header && echo $s3cr3t");
    const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration");
    expect(spans.map((span) => span.name)).toEqual(["shell.parse"]);
    expect(points.map((point) => point.attributes["rpc.method"])).toEqual(["shell.parse"]);
    const text = JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), points.map((point) => point.attributes)]);
    expect(text).not.toContain("s3cr3t");
  });
});
