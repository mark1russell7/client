/**
 * The tests of the speed gate of `highways.route`: the two arms, and the verdict on made-up times. No test here reads the
 * clock of the computer. The command `route-gate.ts` reads it, in a job of its own.
 */

import { describe, expect, it } from "vitest";
import { BOARDS, callRoute, plainRoute, routeCases } from "./route-cases.js";
import { LIMIT, routeGate, ROUNDS, type RouteRead } from "./route-speed.js";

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
  it.each(BOARDS)("give the same routes for $name", async ({ graph }) => {
    expect(await callRoute(graph)).toMatchObject(JSON.parse(JSON.stringify(plainRoute(graph))) as object);
  });

  it("are one case for each board, also for the flip test", async () => {
    for (const times of [1, 2]) expect(routeCases(times).map(({ name }) => name)).toEqual(BOARDS.map(({ name }) => name));
    await expect(Promise.all(routeCases(2).map(({ call }) => call()))).resolves.toHaveLength(BOARDS.length);
  });
});

describe("the verdict of the gate", () => {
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
    // The period is not a multiple of a round, so the two reads of the plain function differ in each round
    const { gate } = await readOf(1.1, (route) => [1, 2, 8, 3, 5][Math.floor(route / 4) % 5]!);
    expect(gate.outcome).toBe("no read");
  });

  it("has a count of rounds that gives each order of the three arms equally", () => {
    expect(ROUNDS % 6).toBe(0);
  });
});
