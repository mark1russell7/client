/**
 * shell.estimate through a client: its result, its effects, a root of the host and its telemetry.
 * `estimate.test.ts` tests the estimate.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { confineToRoot } from "@procedures/fs/module";
import { shellModule } from "../../module.js";
import type { ShellEstimateInput, ShellEstimateOutput } from "../../types.js";

const estimate = (command: string, registry = createRegistry(shellModule)): Promise<ShellEstimateOutput> =>
  new Client(new LocalTransport({ registry })).call<ShellEstimateInput, ShellEstimateOutput>({ service: "shell", operation: "estimate" }, { command });

describe("shell.estimate", () => {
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

  it("gives the starts, the programs and the forks of the text", async () => {
    expect(await estimate("git log | head -3")).toEqual({ starts: 4, programs: 2, forks: 0, exact: true });
    expect(await estimate("cd a && echo b")).toEqual({ starts: 0, programs: 0, forks: 0, exact: true });
  });

  it("declares no effect, and runs under a root of the host", async () => {
    const registry = createRegistry(shellModule);
    expect(registry.get(["shell", "estimate"])?.metadata).toMatchObject({ effects: { reads: [], writes: [] } });
    confineToRoot(registry, process.cwd());
    expect(await estimate("a b", registry)).toEqual({ starts: 2, programs: 1, forks: 0, exact: true });
  });

  it("gives one client span and one duration point for a call, with no part of the line", async () => {
    await capture.reset();
    await estimate("curl -H s3cr3t-header && echo $s3cr3t");
    const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration");
    expect(spans.map((span) => span.name)).toEqual(["shell.estimate"]);
    expect(points.map((point) => point.attributes["rpc.method"])).toEqual(["shell.estimate"]);
    const text = JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), points.map((point) => point.attributes)]);
    expect(text).not.toContain("s3cr3t");
  });
});
