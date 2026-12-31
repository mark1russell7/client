/** The order and the telemetry of the passes of the live views, on a fake database and a fake clock. */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { metrics, SpanStatusCode, trace, type Attributes, type Context, type Meter, type MeterProvider } from "@opentelemetry/api";
import { random } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { fakeViews, type FakeRun } from "../../test/fake-views.js";
import { PassSuperseded } from "./materializer.js";
import { SLOW_RUN_MS } from "./pass-slots.js";
import { CHANGE_DELAY, PASS_ATTRIBUTES, PASS_SPAN, PASS_WAIT, RUN_STOPS } from "./pass-telemetry.js";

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
      // The next run after a stopped run is the same view, with no limit
      runs.forEach((run, index) => {
        if (run.stopped) expect(runs[index + 1]).toMatchObject({ view: run.view, stopped: false });
      });
      // Each pass is one whole round of the views, also when it gave its place back
      const ended = runs.filter((run) => !run.stopped);
      const round = order.get(partition)!;
      expect(ended.length).toBeGreaterThan(0);
      expect(ended.map((run) => run.view)).toEqual(ended.map((_, index) => round[index % round.length]));
      expect(ended.length % round.length).toBe(0);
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
    expect(views.runs.filter((run) => run.partition === "a").map((run) => [run.view, run.stopped])).toEqual([["v0", true], ["v0", false]]);
  });
});

describe("a view that becomes slow", () => {
  it("stops at the limit of its normal place, gives the place to the next partition, and runs one time in full", async () => {
    // A pool of 6 gives 2 places, and 1 of them is a slow place
    const views = await fakeViews({ views: new Map([["a", ["v"]], ["b", ["v"]], ["normal", ["v"]]]), poolSize: 6, runMs: (partition) => (partition === "normal" ? 20 : 5_000) });
    const began = views.clock.now();
    views.change("a", "b", "normal");
    await settle(views);
    await views.end();
    const runs = views.runs.map((run) => [run.partition, run.stopped, run.start - began, run.end - began]);
    const cut = DEBOUNCE_MS + SLOW_RUN_MS;
    expect(runs).toEqual([
      ["a", true, DEBOUNCE_MS, cut],
      ["b", true, DEBOUNCE_MS, cut],
      ["normal", false, cut, cut + 20],
      ["a", false, cut, cut + 5_000],
      ["b", false, cut + 5_000, cut + 10_000],
    ]);
    expect(views.logs.filter((line) => line.includes("The view is slow"))).toHaveLength(2);
  });

  it("loses the work of one run only: a view near the limit does not stop each time", async () => {
    const times = [1_100, 1_100, 900, 1_100, 900, 1_100];
    let run = 0;
    // The first run is the stopped one, and the second run of the same pass takes the same time. A run after the list is one stop too many
    const views = await fakeViews({ views: new Map([["a", ["v"]]]), runMs: () => times[run++] ?? 1 });
    for (let pass = 0; pass < times.length - 1; pass++) {
      views.change("a");
      await settle(views);
    }
    await views.end();
    expect(views.runs.map((entry) => entry.stopped)).toEqual([true, false, false, false, false, false]);
  });

  it("writes no status for the stopped run, and does not run a view whose document changed after the stop", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v"]]]), runMs: () => 5_000 });
    const written: unknown[] = [];
    views.materializer["writeStatus"] = async (_view, _partition, status) => void written.push(status);
    views.change("a");
    await settle(views);
    expect(written).toEqual([expect.objectContaining({ state: "ok" })]);
    const running = views.materializer["running"];
    views.materializer["passes"].forget("a", "v");
    views.change("a");
    await views.clock.advance(DEBOUNCE_MS + SLOW_RUN_MS - 1);
    running.set("a::v", { ...running.get("a::v")!, view: { ...running.get("a::v")!.view, pipeline: [{ $match: {} }] } });
    await settle(views);
    await views.end();
    expect(views.runs.map((entry) => entry.stopped)).toEqual([true, false, true]);
    expect(written).toHaveLength(1);
  });

  it.each([
    [true, [["first", true], ["first", false], ["second", false]]],
    [false, [["first", true], ["first", false]]],
  ])("runs a view on its target when the stopped run wrote a part of its rows (%s), and the second run sees no change", async (partly, order) => {
    const views = await fakeViews({ views: new Map([["a", ["second", "first"]]]), sources: { second: ["out-first"] }, runMs: (_partition, view) => (view === "first" ? 5_000 : 20), partly });
    views.change("a");
    await settle(views);
    await views.end();
    expect(views.runs.map((entry) => [entry.view, entry.stopped])).toEqual(order);
  });
});

describe("a slow view whose next run does not end", () => {
  it.each([
    ["gives way to another process", () => new PassSuperseded("a pass of another process holds the view")],
    ["fails", () => new RangeError("the view fails")],
  ])("stays slow when a short run of it %s, so its next run takes a slow place and does not stop", async (_how, errorOf) => {
    let runMs = 5_000;
    let error: Error | undefined;
    const views = await fakeViews({ views: new Map([["a", ["v"]]]), runMs: () => runMs, outcome: () => {
      if (error) throw error;
      return true;
    } });
    views.change("a");
    await settle(views);
    [runMs, error] = [5, errorOf()];
    views.change("a");
    await settle(views);
    [runMs, error] = [5_000, undefined];
    views.change("a");
    await settle(views);
    await views.end();
    // Only the first run of all is on a normal place
    expect(views.runs.map((run) => run.stopped)).toEqual([true, ...views.runs.slice(1).map(() => false)]);
    expect(views.runs.length).toBeGreaterThanOrEqual(4);
  });
});

describe("the end of the intake", () => {
  it("starts no view of a pass that waits for a slow place, and the stop waits only for the views that run", async () => {
    // 20 views become slow: 16 of them get the slow places, and 4 wait
    const views = await fakeViews({ views: new Map(names(20, "s").map((partition) => [partition, ["v"]])), runMs: () => 5_000 });
    views.change(...names(20, "s"));
    await views.clock.advance(DEBOUNCE_MS + SLOW_RUN_MS + 1);
    expect(views.runs.filter((run) => !run.stopped)).toHaveLength(16);
    views.materializer.stopIntake();
    await views.clock.advance(5_000);
    expect(views.materializer.inFlight()).toBe(0);
    expect(views.runs).toHaveLength(36);
    await views.end();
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
    expect(views.runs.filter((run) => !run.stopped).map((run) => run.view)).toEqual(order);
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
    // Only the first pass of `slow` has a run on a normal place
    expect(spans.map((span) => span.attributes[PASS_ATTRIBUTES.stops])).toEqual([0, 1, 0]);
  });

  it("measures the wait for each place and the delay of a change, with no partition in the attributes", async () => {
    await passes();
    const own = (await capture.metricPoints()).filter((point) => point.type === "histogram" && [PASS_WAIT, CHANGE_DELAY].includes(point.name));
    const read = own.map((point) => [point.name, point.attributes, (point.value as { count: number; sum?: number }).count, Number((point.value as { sum?: number }).sum?.toFixed(3))]);
    expect(read).toEqual([
      [PASS_WAIT, { [PASS_ATTRIBUTES.place]: "normal" }, 2, 0],
      [PASS_WAIT, { [PASS_ATTRIBUTES.place]: "slow" }, 2, 0],
      // The debounce and the views: 0.12 s, two times 3.1 s, and the stopped run of 1 s
      [CHANGE_DELAY, { [PASS_ATTRIBUTES.place]: "normal" }, 1, 0.12],
      [CHANGE_DELAY, { [PASS_ATTRIBUTES.place]: "slow", "error.type": "RangeError" }, 2, 7.2],
    ]);
  });

  it("gives one delay for a change whose first pass gives way, from the change to the end of the pass that writes it", async () => {
    let held = true;
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      if (held) throw new PassSuperseded("a pass of another process holds the view");
      return true;
    } });
    views.change("a");
    await settle(views);
    const delays = async (): Promise<unknown[]> => (await capture.metricPoints()).filter((point) => point.name === CHANGE_DELAY).map((point) => point.value);
    expect(await delays()).toEqual([]);
    held = false;
    // The view runs again 1 s after its pass gave way: 0.12 s, 1 s and 0.12 s
    await views.clock.advance(1_000);
    await settle(views);
    await views.end();
    expect(views.runs).toHaveLength(2);
    expect(await delays()).toEqual([expect.objectContaining({ count: 1, sum: expect.closeTo(1.24, 6) as number })]);
  });

  it("keeps the time of a change that gave way when another change of the partition starts a pass before the retry", async () => {
    let held = true;
    const views = await fakeViews({ views: new Map([["a", ["v0", "v1"]]]), sources: { v1: ["others"] }, runMs: () => 20, outcome: (_partition, view) => {
      if (held && view === "v0") throw new PassSuperseded("a pass of another process holds the view");
      return true;
    } });
    views.change("a");
    await settle(views);
    held = false;
    // A pass of the other view only: 0.12 s
    views.materializer["schedule"]("a", "others");
    await settle(views);
    await views.clock.advance(1_000);
    await settle(views);
    await views.end();
    const point = (await capture.metricPoints()).find((each) => each.name === CHANGE_DELAY)!.value as { count: number; min: number; max: number };
    expect(point.count).toBe(2);
    expect(point.min).toBeCloseTo(0.12, 6);
    expect(point.max).toBeCloseTo(1.24, 6);
  });

  it("gives the span the failure of a view also when a later view of the pass gives way, and records no delay", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v0", "v1"]]]), runMs: () => 20, outcome: (_partition, view) => {
      if (view === "v0") throw new RangeError("the view fails");
      throw new PassSuperseded("a pass of another process holds the view");
    } });
    views.change("a");
    await settle(views);
    await views.end();
    const [span] = (await capture.spans()).filter((each) => each.name === PASS_SPAN);
    expect([span?.attributes["error.type"], span?.status.code]).toEqual(["RangeError", SpanStatusCode.ERROR]);
    expect((await capture.metricPoints()).filter((point) => point.name === CHANGE_DELAY)).toEqual([]);
  });

  it("gives the span the failure of a view also when the intake ends before the next view", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v0", "v1"]]]), runMs: () => 20, outcome: () => {
      throw new RangeError("the view fails");
    } });
    views.change("a");
    await views.clock.advance(DEBOUNCE_MS + 10);
    views.materializer.stopIntake();
    await views.clock.advance(1_000);
    await views.end();
    expect(views.runs).toHaveLength(1);
    const [span] = (await capture.spans()).filter((each) => each.name === PASS_SPAN);
    expect([span?.attributes["error.type"], span?.status.code]).toEqual(["RangeError", SpanStatusCode.ERROR]);
  });

  it("gives a change that gave way one delay when another change of the same source writes it, and its retry runs no pass", async () => {
    let held = true;
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      if (held) throw new PassSuperseded("a pass of another process holds the view");
      return true;
    } });
    views.change("a");
    await settle(views);
    held = false;
    // The pass of the second change writes both changes: 0.2 s after the first one, 0.1 s and 0.02 s
    views.change("a");
    await settle(views);
    await views.clock.advance(1_500);
    await settle(views);
    await views.end();
    expect(views.runs).toHaveLength(2);
    const point = (await capture.metricPoints()).find((each) => each.name === CHANGE_DELAY)!.value as { count: number; max: number };
    expect(point.count).toBe(1);
    expect(point.max).toBeCloseTo((views.runs[1]!.end - views.runs[0]!.start + DEBOUNCE_MS) / 1000, 6);
  });

  it("keeps the time of the first change when two views give way in turns", async () => {
    let held = "v1";
    const views = await fakeViews({ views: new Map([["a", ["v0", "v1"]]]), runMs: () => 20, outcome: (_partition, view) => {
      if (view === held) throw new PassSuperseded("a pass of another process holds the view");
      return true;
    } });
    const began = views.clock.now();
    views.change("a");
    await settle(views);
    held = "v0";
    views.change("a");
    await settle(views);
    expect((await capture.metricPoints()).filter((point) => point.name === CHANGE_DELAY)).toEqual([]);
    held = "";
    await views.clock.advance(1_500);
    await settle(views);
    await views.end();
    const point = (await capture.metricPoints()).find((each) => each.name === CHANGE_DELAY)!.value as { count: number; max: number };
    expect(point.count).toBe(1);
    expect(point.max).toBeCloseTo((views.runs.at(-1)!.end - began) / 1000, 6);
  });

  it("gives the pass that fails after a view gave way the time of the change, and a later change has only its own time", async () => {
    let error: Error | undefined = new PassSuperseded("a pass of another process holds the view");
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      if (error) throw error;
      return true;
    } });
    views.change("a");
    await settle(views);
    error = new RangeError("the view fails");
    await views.clock.advance(1_000);
    await settle(views);
    error = undefined;
    await views.clock.advance(60_000);
    views.change("a");
    await settle(views);
    await views.end();
    const points = (await capture.metricPoints()).filter((each) => each.name === CHANGE_DELAY);
    const read = points.map((point) => [point.attributes["error.type"], Number((point.value as { sum: number }).sum.toFixed(3))]);
    expect(read.sort()).toEqual([[undefined, 0.12], ["RangeError", 1.24]]);
  });

  it("runs a view again after it gave way, also when another pass of it failed before", async () => {
    let error: Error | undefined = new PassSuperseded("a pass of another process holds the view");
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      if (error) throw error;
      return true;
    } });
    views.change("a");
    await settle(views);
    error = new RangeError("the server had a short fault");
    views.change("a");
    await settle(views);
    error = undefined;
    await views.clock.advance(1_500);
    await settle(views);
    await views.end();
    expect(views.runs).toHaveLength(3);
  });

  it("keeps no time of a view that is deleted while its run gives way", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      throw new PassSuperseded("a pass of another process holds the view");
    } });
    views.change("a");
    await views.clock.advance(DEBOUNCE_MS + 10);
    views.materializer["tearDown"]("a::v0");
    await settle(views);
    expect([views.materializer["owedSince"].size, views.materializer["behind"].size]).toEqual([0, 0]);
    await views.end();
  });

  it("gives a failed write the class of the error of the driver", async () => {
    const views = await fakeViews({ views: new Map([["a", ["v0"]]]), runMs: () => 20, outcome: () => {
      throw new Error("the write of a group of rows: the range is wrong", { cause: new RangeError("the range is wrong") });
    } });
    views.change("a");
    await settle(views);
    await views.end();
    const [span] = (await capture.spans()).filter((each) => each.name === PASS_SPAN);
    expect(span?.attributes["error.type"]).toBe("RangeError");
  });

  it("counts the runs that the limit of a normal place stopped, with no partition in the attributes", async () => {
    await passes();
    const own = (await capture.metricPoints()).filter((point) => point.name === RUN_STOPS);
    expect(own.map((point) => [point.attributes, point.value])).toEqual([[{}, 1]]);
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
      getMeter: () => ({ createCounter: () => ({ add: () => undefined }), createHistogram: (name: string) => ({ record: (value: number, attributes: Attributes = {}, from?: Context) => void points.push({ name, attributes, value, spanId: from && trace.getSpanContext(from)?.spanId }) }) }) as unknown as Meter,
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
