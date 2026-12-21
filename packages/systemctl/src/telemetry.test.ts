/**
 * The telemetry of the `systemctl` runs, with the fake shell. Each run gives a span with its verb
 * and, for a failure, a log record. No unit name, value or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createSystemctlModule, systemctlModule } from "./module.js";

const module = createSystemctlModule({ executable: "/usr/bin/systemctl" });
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
const records = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
    points: await capture.metricPoints(),
  });

describe("the telemetry of systemctl", () => {
  it("gives each procedure a span with its verb, with no unit name or value", async () => {
    const unit = "zq9unit.service";
    const cases: [string, unknown, string][] = [
      ["show", { unit }, "show"],
      ["isActive", { unit }, "is-active"],
      ["isEnabled", { unit }, "is-enabled"],
      ["start", { units: [unit] }, "start"],
      ["stop", { units: [unit] }, "stop"],
      ["restart", { units: [unit] }, "restart"],
      ["enable", { units: [unit] }, "enable"],
      ["disable", { units: [unit] }, "disable"],
      ["daemonReload", {}, "daemon-reload"],
      ["setProperty", { unit, properties: { Description: "zq9value" } }, "set-property"],
    ];
    expect(cases.map(([name]) => `systemctl.${name}`)).toEqual(systemctlModule.procedures.map((procedure) => procedure.path.join(".")));
    for (const [name, input] of cases) await call(fakeShell({ stdout: "active\n" }), ["systemctl", name], input);
    expect((await spans()).map((span) => span.name)).toEqual(cases.map(([, , verb]) => `systemctl ${verb}`));
    expect(await exported()).not.toContain("zq9");
  });

  it("takes the verb and not the unit name: a unit that has the name of a verb changes nothing", async () => {
    await call(fakeShell({}), ["systemctl", "stop"], { units: ["start"] });
    expect((await spans())[0]?.name).toBe("systemctl stop");
  });

  it("gives an inactive unit no error, and a failed start an error span and a log record", async () => {
    await call(fakeShell({ exitCode: 3, stdout: "inactive\n" }), ["systemctl", "isActive"], { unit: "a.service" });
    expect((await spans())[0]?.status.code).toBe(SpanStatusCode.UNSET);
    expect(await records()).toEqual([]);
    await capture.reset();
    await call(fakeShell({ exitCode: 1, stderr: "zq9error" }), ["systemctl", "start"], { units: ["a.service"] });
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect((await records())[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
