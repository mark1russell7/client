/**
 * The telemetry of the `etcdctl` runs, with the fake shell. Each run gives a span with its verb
 * and, for a failure, a log record. No key, value, endpoint or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createEtcdctlModule } from "./module.js";

const module = createEtcdctlModule({ executable: "/usr/bin/etcdctl" });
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

describe("the telemetry of etcdctl", () => {
  it("gives each run a span with its verb, with no key, value or endpoint", async () => {
    const stdout = '{"header":{"revision":1},"ID":5,"TTL":1}';
    const common = { key: "zq9key", endpoints: ["zq9host:2379"] };
    await call(fakeShell({ stdout }), ["etcdctl", "get"], common);
    await call(fakeShell({ stdout }), ["etcdctl", "put"], { ...common, value: "zq9value" });
    await call(fakeShell({ stdout }), ["etcdctl", "delete"], common);
    await call(fakeShell({ stdout }), ["etcdctl", "leaseGrant"], { ttlSeconds: 1 });
    await call(fakeShell({ stdout }), ["etcdctl", "leaseRevoke"], { id: "5" });
    expect((await spans()).map((span) => span.name)).toEqual(["etcdctl get", "etcdctl put", "etcdctl del", "etcdctl lease grant", "etcdctl lease revoke"]);
    expect(await exported()).not.toContain("zq9");
  });

  it("gives a failed run an error span and a log record in its trace", async () => {
    await call(fakeShell({ exitCode: 1, stderr: "zq9error" }), ["etcdctl", "put"], { key: "a", value: "zq9value" });
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
