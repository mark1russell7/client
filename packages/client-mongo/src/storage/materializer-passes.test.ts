/** The order and the telemetry of the passes of the live views, on a fake database and a fake clock. */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { metrics, SpanStatusCode, trace, type Attributes, type Context, type Meter, type MeterProvider } from "@opentelemetry/api";
import { random } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { fakeViews, type FakeRun } from "../../test/fake-views.js";
import { CHANGE_DELAY, PASS_ATTRIBUTES, PASS_SPAN, PASS_WAIT } from "./pass-telemetry.js";

/** The debounce of the materializer. */
const DEBOUNCE_MS = 100;

type Views = Awaited<ReturnType<typeof fakeViews>>;

/** This function moves the clock until no pass runs or waits. */
async function settle(views: Views): Promise<void> {
  await views.clock.advance(DEBOUNCE_MS);
  while (views.materializer.inFlight() > 0 || views.materializer["timers"].size > 0) await views.clock.advance(DEBOUNCE_MS);
}

const names = (count: number, name: string): string[] => Array.from({ length: count }, (_, index) => `${name}${index}`);

describe("the order of the runs inside one partition", () => {
  it.each(names(20, "seed-"))("runs one view at a time, in the order of the views, for each set of times (%s)", async (seed) => {
    const draw = random(`pass-order-${seed}`);
    const partitions = names(draw.int(3, 8), "t");
    const order = new Map(partitions.map((partition) => [partition, names(draw.int(1, 6), "v")]));
    // A pool of 6 gives 2 places, so the passes wait, and a run over 1 s makes a partition slow
    const views = await fakeViews({ views: order, poolSize: 6, runMs: () => draw.int(1, 1_600) });
    for (let burst = 0; burst < 6; burst++) {
      views.change(...partitions.filter(() => draw.chance(0.6)));
      await views.clock.advance(draw.int(0, 2_500));
    }
    views.change(...partitions);
    await settle(views);
    await views.end();
    for (const partition of partitions) {
      const runs: FakeRun[] = views.runs.filter((run) => run.partition === partition);
      runs.slice(1).forEach((run, index) => expect(run.start).toBeGreaterThanOrEqual(runs[index]!.end));
      // Each pass is one whole round of the views, also when it gave its place back
      const round = order.get(partition)!;
      expect(runs.length).toBeGreaterThan(0);
      expect(runs.map((run) => run.view)).toEqual(runs.map((_, index) => round[index % round.length]));
      expect(runs.length % round.length).toBe(0);
    }
  });

  it.each([
    ["the first view ran", 1_000],
    ["the pass waited for a slow place", 6_000],
  ])("does not run the old form of a view whose document changed while %s", async (_when, afterMs) => {
    const views = await fakeViews({ views: new Map([["a", ["v0", "v1"]], ["b", ["v0"]]]), poolSize: 6, runMs: (partition) => (partition === "a" ? 5_000 : 8_000) });
    // The first pass of b makes it slow, so its second pass holds the one slow place
    views.change("b");
    await settle(views);
    views.change("a", "b");
    await views.clock.advance(DEBOUNCE_MS + afterMs);
    const key = "a::v1";
    const running = views.materializer["running"];
    // The view of a new document takes the key at once, and it runs after the pass
    running.set(key, { ...running.get(key)!, view: { ...running.get(key)!.view, pipeline: [{ $match: {} }] } });
    await settle(views);
    await views.end();
    expect(views.runs.filter((run) => run.partition === "a").map((run) => run.view)).toEqual(["v0"]);
  });
});

describe("the views after a changed view", () => {
  it.each([
    [true, ["first", "second"]],
    [false, ["first"]],
  ])("runs a view on the target of a view whose result changed (%s) in the same pass", async (changed, order) => {
    const views = await fakeViews({ views: new Map([["a", ["second", "first"]]]), sources: { second: ["out-first"] }, runMs: () => 1_500, outcome: (_partition, view) => view === "first" && changed });
    views.change("a");
    await settle(views);
    await views.end();
    expect(views.runs.map((run) => run.view)).toEqual(order);
  });
});

describe("the telemetry of a pass", () => {
  const capture = captureTelemetry();
  let restore: () => void;
  /** The span ids in the contexts of the points: an SDK with exemplars reads them there, and the SDK of today keeps none. */
  const points: Array<{ name: string; attributes: Attributes; spanId: string | undefined; value: number }> = [];

  beforeAll(() => {
    restore = capture.register();
  });
  afterEach(async () => {
    points.length = 0;
    await capture.reset();
  });
  afterAll(async () => {
    restore();
    await capture.shutdown();
  });

  /** One slow pass of `slow` with two views, then a pass of `fast`, and a second pass of `slow`. The view `v0` of `slow` fails. */
  async function passes(): Promise<Views> {
    const views = await fakeViews({ views: new Map([["slow", ["v0", "v1"]], ["fast", ["v0"]]]), runMs: (partition) => (partition === "slow" ? 1_500 : 20), outcome: (partition, view) => {
      if (partition === "slow" && view === "v0") throw new RangeError("the view fails");
      return true;
    } });
    views.change("slow", "fast");
    await settle(views);
    views.change("slow");
    await settle(views);
    await views.end();
    return views;
  }

  it("gives each pass one root span with its partition, its place and its failure", async () => {
    await passes();
    const spans = (await capture.spans()).filter((span) => span.name === PASS_SPAN);
    const seen = spans.map((span) => [span.attributes[PASS_ATTRIBUTES.partition], span.attributes[PASS_ATTRIBUTES.place], span.attributes[PASS_ATTRIBUTES.waited], span.attributes["error.type"], span.status.code, span.parentSpanContext]);
    // The first pass of `slow` starts on a normal place, and goes to a slow one before its second view
    expect(seen).toEqual([
      ["fast", "normal", 0, undefined, SpanStatusCode.UNSET, undefined],
      ["slow", "slow", 0, "RangeError", SpanStatusCode.ERROR, undefined],
      ["slow", "slow", 0, "RangeError", SpanStatusCode.ERROR, undefined],
    ]);
  });

  it("measures the wait for each place and the delay of a change, with no partition in the attributes", async () => {
    await passes();
    const own = (await capture.metricPoints()).filter((point) => point.type === "histogram" && [PASS_WAIT, CHANGE_DELAY].includes(point.name));
    const read = own.map((point) => [point.name, point.attributes, (point.value as { count: number; sum?: number }).count, Number((point.value as { sum?: number }).sum?.toFixed(3))]);
    expect(read).toEqual([
      [PASS_WAIT, { [PASS_ATTRIBUTES.place]: "normal" }, 2, 0],
      [PASS_WAIT, { [PASS_ATTRIBUTES.place]: "slow" }, 2, 0],
      // The debounce and the views: 0.12 s, and two times 3.1 s
      [CHANGE_DELAY, { [PASS_ATTRIBUTES.place]: "normal" }, 1, 0.12],
      [CHANGE_DELAY, { [PASS_ATTRIBUTES.place]: "slow", "error.type": "RangeError" }, 2, 6.2],
    ]);
  });

  it("records the wait of a pass that finds no place", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v"]], ["b", ["v"]]]), poolSize: 3, runMs: () => 400 });
    views.change("a", "b");
    await settle(views);
    await views.end();
    const waits = (await capture.spans()).filter((span) => span.name === PASS_SPAN).map((span) => span.attributes[PASS_ATTRIBUTES.waited]);
    expect(waits).toEqual([0, 0.4]);
  });

  it("records each point in the context of the span of its pass, so the partition is an exemplar", async () => {
    const real = metrics.getMeterProvider();
    const provider: MeterProvider = {
      getMeter: () => ({ createHistogram: (name: string) => ({ record: (value: number, attributes: Attributes = {}, from?: Context) => void points.push({ name, attributes, value, spanId: from && trace.getSpanContext(from)?.spanId }) }) }) as unknown as Meter,
    };
    metrics.disable();
    metrics.setGlobalMeterProvider(provider);
    try {
      await passes();
    } finally {
      metrics.disable();
      metrics.setGlobalMeterProvider(real);
    }
    const partitionOf = new Map((await capture.spans()).map((span) => [span.spanContext().spanId, span.attributes[PASS_ATTRIBUTES.partition]]));
    expect(points.map((point) => [point.name, partitionOf.get(point.spanId!)])).toEqual([
      [PASS_WAIT, "slow"],
      [PASS_WAIT, "fast"],
      [CHANGE_DELAY, "fast"],
      [PASS_WAIT, "slow"],
      [CHANGE_DELAY, "slow"],
      [PASS_WAIT, "slow"],
      [CHANGE_DELAY, "slow"],
    ]);
    for (const point of points) expect(Object.values(point.attributes)).not.toContain("fast");
  });
});
