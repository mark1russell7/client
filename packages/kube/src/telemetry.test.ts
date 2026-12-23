/**
 * The telemetry of the runs, with the fake shell. Each run gives a span with its verb and, for a failure, a log record.
 * No name, selector, object or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createKubeModule } from "./module.js";

const module = createKubeModule({ kubectl: "/usr/bin/kubectl", kind: "/usr/bin/kind" });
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

describe("the telemetry of kubectl and kind", () => {
  it("gives each run a span with its verb, with no name, selector or object", async () => {
    await call(fakeShell(), ["kube", "pods"], { namespace: "zq9space", selector: "app=zq9" });
    await call(fakeShell(), ["kube", "apply"], { objects: [{ kind: "ConfigMap", metadata: { name: "zq9map" } }] });
    await call(fakeShell(), ["kube", "mark"], { mark: "annotation", kind: "node", name: "zq9node", values: { zq9: "zq9" } });
    await call(fakeShell(), ["kube", "rollout"], { name: "zq9web", restart: true });
    await call(fakeShell(), ["kube", "cordon"], { node: "zq9node", on: false });
    await call(fakeShell(), ["kind", "create"], { name: "zq9lab" });
    await call(fakeShell(), ["kind", "load"], { images: ["zq9image"] });
    expect((await spans()).map((span) => span.name)).toEqual([
      "kubectl get",
      "kubectl apply",
      "kubectl annotate",
      "kubectl rollout restart",
      "kubectl rollout status",
      "kubectl uncordon",
      "kind create cluster",
      "kind load docker-image",
    ]);
    expect(await exported()).not.toContain("zq9");
  });

  it("gives a failed run an error span and a log record in its trace", async () => {
    await call(fakeShell({ exitCode: 1, stderr: "zq9error" }), ["kube", "delete"], { kind: "pod", name: "zq9web" });
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
