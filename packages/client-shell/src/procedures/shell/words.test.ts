/**
 * shell.words through a client: its result, its effects, a root of the host and its telemetry.
 * `src/estimate.test.ts` tests the words.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { confineToRoot } from "@procedures/fs/module";
import { shellModule } from "../../module.js";
import type { ShellWordsInput, ShellWordsOutput } from "../../types.js";

const words = (command: string, registry = createRegistry(shellModule)): Promise<ShellWordsOutput> =>
  new Client(new LocalTransport({ registry })).call<ShellWordsInput, ShellWordsOutput>({ service: "shell", operation: "words" }, { command, program: "git" });

describe("shell.words", () => {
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

  it("gives the words of each call of the program", async () => {
    expect(await words("git log | head -3; git push $(echo origin) --force")).toEqual({ calls: [["log"], ["push", "$(echo origin)", "--force"]], exact: true });
    expect(await words("ls git")).toEqual({ calls: [], exact: true });
    // A name that bash makes at run time can be the program.
    expect(await words("$TOOL a")).toEqual({ calls: [["a"]], exact: false });
  });

  it("declares no effect, and runs under a root of the host", async () => {
    const registry = createRegistry(shellModule);
    expect(registry.get(["shell", "words"])?.metadata).toMatchObject({ effects: { reads: [], writes: [] } });
    confineToRoot(registry, process.cwd());
    expect(await words("git a", registry)).toEqual({ calls: [["a"]], exact: true });
  });

  it("gives one client span and one duration point for a call, with no part of the line", async () => {
    await capture.reset();
    await words("git -c s3cr3t-header fetch");
    const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration");
    expect(spans.map((span) => span.name)).toEqual(["shell.words"]);
    expect(points.map((point) => point.attributes["rpc.method"])).toEqual(["shell.words"]);
    const text = JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), points.map((point) => point.attributes)]);
    expect(text).not.toContain("s3cr3t");
  });
});
