/**
 * The tests of the speed gate of `highways.route`: the two arms, and the verdict on made-up times.
 *
 * The last test reads the clock, so only CI starts it. It fails for a block only: a runner with other work can give no read.
 * A no read writes a warning into the summary of the job.
 * A mutation run has changed code with counters in it, so this test does not start there.
 */

import { writeGateLine } from "@mark1russell7/rigor-bench";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BOARDS, callRoute, plainRoute, routeCases } from "./route-cases.js";
import { LIMIT, routeGate, routeLine, ROUNDS, type RouteRead } from "./route-speed.js";

/** This function reads the gate with a made-up clock. The plain function takes 1 ms, and each route of `noise` adds a part of it. */
async function readOf(callMs: number, noise: (route: number) => number = (route) => 1 + (route % 5) / 100): Promise<RouteRead> {
  let ms = 0;
  let routes = 0;
  const arm = (cost: number) => (): void => {
    ms += cost * noise((routes += 1));
  };
  return routeGate(BOARDS.map(({ name }) => ({ name, plain: arm(1), call: arm(callMs) })), { now: () => ms });
}

describe("the two arms of the gate", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it.each(BOARDS)("give the same routes for $name", async ({ graph }) => {
    expect(await callRoute(graph)).toMatchObject(JSON.parse(JSON.stringify(plainRoute(graph))) as object);
  });

  it("are one case for each board, also for the flip test", async () => {
    for (const times of [1, 2]) expect(routeCases(times).map(({ name }) => name)).toEqual(BOARDS.map(({ name }) => name));
  });

  it("start the procedure one time or two times for a call, and never for the plain function", async () => {
    const spansOf = async (route: () => unknown): Promise<number> => {
      await capture.reset();
      await route();
      return (await capture.spans()).filter(({ name }) => name === "highways.route").length;
    };
    for (const times of [1, 2]) {
      for (const { plain, call } of routeCases(times)) expect([await spansOf(plain), await spansOf(call)]).toEqual([0, times]);
    }
  });
});

describe("the verdict of the gate", () => {
  it("has a line with the outcome of each board, and no line for a pass", () => {
    const readWith = (...outcomes: readonly string[]): RouteRead => ({ gate: { reason: "made up" }, verdict: { cases: outcomes.map((outcome, at) => ({ case: BOARDS[at]!.name, outcome })) } }) as unknown as RouteRead;
    expect(routeLine(readWith("within", "within"), true)).toBeUndefined();
    expect(routeLine(readWith("beyond", "within"), true)).toMatchObject({ outcome: "block", level: "error", total: 2, blocks: { count: 1 } });
    expect(routeLine(readWith("within", "cannot decide"), false)).toMatchObject({ outcome: "no read", level: "warning", total: 2, noReads: { count: 1 } });
  });

  it("passes a call with a small cost", async () => {
    const { gate, verdict } = await readOf(1.1);
    expect(gate.outcome).toBe("pass");
    expect(verdict).toMatchObject({ limit: LIMIT });
    expect(verdict.cases.map((item) => item.case)).toEqual(BOARDS.map(({ name }) => name));
  });

  it("blocks a call that routes the graph two times, for each board", async () => {
    const { gate } = await readOf(2.1);
    expect(gate.outcome).toBe("block");
    expect([...gate.blocks].sort()).toEqual(BOARDS.map(({ name }) => name));
  });

  it("gives no pass when the plain function differs too much from itself", async () => {
    // The cost of one route is from 1 to 27 ms, in an order that does not repeat in a read
    const { gate } = await readOf(1.1, (route) => 27 ** ((route * 0.618034) % 1));
    expect(gate.outcome).toBe("no read");
  });

  it("has a count of rounds that gives each order of the three arms equally", () => {
    expect(ROUNDS % 6).toBe(0);
  });
});

describe.runIf(process.env["CI"] !== undefined && process.env["STRYKER_MUTATOR_WORKER"] === undefined)("the time of highways.route on this computer", () => {
  it(`is not above ${String(LIMIT)} times the time of the plain function`, { timeout: 120_000 }, async () => {
    const read = await routeGate(routeCases());
    const { gate, verdict } = read;
    writeGateLine(routeLine(read, false));
    expect(gate.blocks, `${gate.reason} ${JSON.stringify(verdict.cases)}`).toEqual([]);
  });
});
