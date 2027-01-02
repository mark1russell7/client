/** The metrics of the task store, read from a meter provider of the test. */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { metrics, type Attributes, type MeterProvider } from "@opentelemetry/api";
import { McpTaskStore } from "./tasks.js";

/** The sum of each series: the name of the metric, and its one attribute. */
let sums: Record<string, number>;

/** A provider that adds the points of each series. */
function recorder(): MeterProvider {
  const instrument = (name: string) => ({
    add(value: number, attributes: Attributes = {}): void {
      const series = [name, ...Object.values(attributes)].join(" ");
      sums[series] = (sums[series] ?? 0) + value;
    },
  });
  return { getMeter: () => ({ createCounter: instrument, createUpDownCounter: instrument }) } as unknown as MeterProvider;
}

beforeEach(() => {
  sums = {};
  metrics.disable();
  metrics.setGlobalMeterProvider(recorder());
});
afterEach(() => metrics.disable());

const request = { method: "tools/call", params: { name: "x" } } as const;

describe("the metrics of the task store", () => {
  it("give the stored tasks, the running tasks and each refusal by its code", async () => {
    const store = new McpTaskStore({ maxRunning: 1, maxStored: 2 });
    const first = await store.createTask({}, 1, request);
    expect(sums).toEqual({ "procedures.mcp.tasks.stored": 1, "procedures.mcp.tasks.running": 1 });
    await store.createTask({}, 2, request);
    expect(sums).toMatchObject({ "procedures.mcp.tasks.refused RATE_LIMITED": 1, "procedures.mcp.tasks.stored": 2, "procedures.mcp.tasks.running": 1 });
    await expect(store.createTask({}, 3, request, "other")).rejects.toThrow("limit of stored tasks");
    expect(sums).toMatchObject({ "procedures.mcp.tasks.refused TASKS_FULL": 1, "procedures.mcp.tasks.stored": 2 });
    store.settle(first.taskId);
    expect(sums).toMatchObject({ "procedures.mcp.tasks.running": 0 });
    await store.close();
    expect(sums).toMatchObject({ "procedures.mcp.tasks.stored": 0, "procedures.mcp.tasks.running": 0 });
  });

  it("give the sum of two stores, and the full level to a provider that comes later", async () => {
    const [one, two] = [new McpTaskStore(), new McpTaskStore()];
    await one.createTask({}, 1, request);
    await two.createTask({}, 1, request);
    expect(sums["procedures.mcp.tasks.stored"]).toBe(2);
    sums = {};
    metrics.disable();
    metrics.setGlobalMeterProvider(recorder());
    await one.createTask({}, 2, request);
    expect(sums["procedures.mcp.tasks.stored"]).toBe(2);
    await Promise.all([one.close(), two.close()]);
  });
});
