/**
 * The telemetry of `tc` and `iptables`, with the fake shell. Each run gives a span with its verb and, for a failure, a log record.
 * No container, device, address or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createLinuxNetModule } from "./module.js";

const module = createLinuxNetModule({ docker: "/usr/bin/docker" });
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
afterEach(async () => {
  await capture.reset();
});

async function call(shell: FakeShell, path: ProcedurePath, input: unknown): Promise<unknown> {
  try {
    return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module) }));
  } catch (error) {
    return error;
  }
}

const spans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
    points: await capture.metricPoints(),
  });

describe("the telemetry of tc and iptables", () => {
  it("gives each run a span with its verb, with no container, device or address", async () => {
    const place = { container: "zq9lab" };
    await call(fakeShell(), ["tc", "show"], { ...place, device: "zq9dev" });
    await call(fakeShell(), ["tc", "set"], { ...place, device: "zq9dev", netem: { delayMs: 50 } });
    await call(fakeShell(), ["tc", "clear"], { ...place, device: "zq9dev" });
    await call(fakeShell(), ["iptables", "list"], { ...place, chain: "zq9chain" });
    await call(fakeShell({ exitCode: 1 }), ["iptables", "remove"], { ...place, rule: { chain: "zq9chain", source: "203.0.113.77", jump: "DROP" } });
    await call(fakeShell(), ["iptables", "remove"], { ...place, family: "ipv6", rule: { chain: "zq9chain", jump: "zq9jump" } });
    await call(fakeShell(), ["iptables", "chain"], { ...place, chain: "zq9chain", action: "delete" });
    expect((await spans()).map((span) => span.name)).toEqual([
      "tc qdisc show",
      "tc qdisc replace",
      "tc qdisc delete",
      "iptables list",
      "iptables check",
      "ip6tables check",
      "ip6tables delete",
      "iptables flush",
      "iptables delete-chain",
    ]);
    // A rule that is not there is an answer, not a failure
    expect((await spans()).filter((span) => span.status.code === SpanStatusCode.ERROR)).toEqual([]);
    expect(await exported()).not.toMatch(/zq9|203\.0\.113/);
  });

  it("gives a failed run an error span and a log record in its trace", async () => {
    await call(fakeShell({ exitCode: 2, stderr: "zq9error" }), ["tc", "set"], { container: "zq9lab", netem: { lossPercent: 1 } });
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
