/**
 * The tests of the generated procedures of the entry `@mark1russell7/algebra/clock`: civil time in a time zone, and
 * daily windows. Each procedure gives the value of the function of its entry, through JSON.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import * as clock from "@mark1russell7/algebra/clock";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { algebraClockManifest, algebraModule } from "./module.js";

const registry = createRegistry(algebraModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["algebra", "clock", name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const HOUR = 3_600_000;
const ZONE = "America/New_York";
/** Noon UTC of 8 March 2026. The clocks of New York go from 02:00 to 03:00 on this day. */
const SPRING = Date.UTC(2026, 2, 8, 12);
/** Noon UTC of 1 November 2026. The clocks of New York show 01:30 two times on this day. */
const AUTUMN = Date.UTC(2026, 10, 1, 12);
const TWO_TIMES = Date.UTC(2026, 10, 1, 1, 30);
const night: clock.TimeWindow = { zone: ZONE, start: "22:00", end: "06:30" };

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  firstInstantOf: [{ wall: TWO_TIMES, zone: ZONE }, clock.firstInstantOf(TWO_TIMES, ZONE)],
  inWindow: [{ instant: AUTUMN, window: night }, clock.inWindow(AUTUMN, night)],
  instantsOf: [{ wall: TWO_TIMES, zone: ZONE }, clock.instantsOf(TWO_TIMES, ZONE)],
  localTime: [{ instant: SPRING, zone: ZONE }, clock.localTime(SPRING, ZONE)],
  nextBoundary: [{ instant: AUTUMN, window: night }, clock.nextBoundary(AUTUMN, night)],
  offsetChanges: [{ from: SPRING - 48 * HOUR, to: SPRING + 48 * HOUR, zone: ZONE }, clock.offsetChanges(SPRING - 48 * HOUR, SPRING + 48 * HOUR, ZONE)],
  windowProblems: [{ window: { ...night, zone: "Not/AZone" } }, clock.windowProblems({ ...night, zone: "Not/AZone" })],
};

describe("the generated procedures algebra.clock.*", () => {
  it.each(Object.entries(CASES))("algebra.clock.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure, and each procedure has no effect", () => {
    expect(algebraClockManifest.procedures.map(({ name }) => name).sort()).toEqual(Object.keys(CASES).sort());
    for (const procedure of algebraClockManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });

  it("have a procedure or a decision for each function of the entry", () => {
    const functions = Object.entries(clock).filter(([, value]) => typeof value === "function").map(([name]) => name);
    const decided = Object.keys(unwrapped.homes["@mark1russell7/algebra/clock"]);
    expect([...algebraClockManifest.procedures.map(({ name }) => name), ...decided].sort()).toEqual(functions.sort());
    expect(algebraClockManifest.exempt.map(({ name }) => name).sort()).toEqual(decided.sort());
  });

  it("give the two instants of a wall-clock time that a clock shows two times, and no instant of a time in a gap", async () => {
    const instants = await call<number[]>("instantsOf", { wall: TWO_TIMES, zone: ZONE });
    expect(instants).toHaveLength(2);
    expect(instants[1]! - instants[0]!).toBe(HOUR);
    expect(await call("instantsOf", { wall: Date.UTC(2026, 2, 8, 2, 30), zone: ZONE })).toEqual([]);
  });

  it("agree with the home at each hour of the two days with an offset change", async () => {
    for (const day of [SPRING, AUTUMN]) {
      for (let hour = -24; hour <= 24; hour += 1) {
        const instant = day + hour * HOUR;
        expect(await call("localTime", { instant, zone: ZONE })).toEqual(asJson(clock.localTime(instant, ZONE)));
        expect(await call("inWindow", { instant, window: night })).toBe(clock.inWindow(instant, night));
        expect(await call("nextBoundary", { instant, window: night })).toEqual(asJson(clock.nextBoundary(instant, night)));
      }
    }
  });

  it("give null for a name that is no time zone, and refuse an instant that is no number", async () => {
    expect(await call("localTime", { instant: SPRING, zone: "Not/AZone" })).toBeNull();
    await expect(call("localTime", { instant: "today", zone: ZONE })).rejects.toThrow(/instant/);
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/algebra, the entry clock",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["algebra", "clock", "localTime"], input: { instant: SPRING, zone: "Secret/Zone" }, secret: "Secret/Zone" },
      { path: ["algebra", "clock", "localTime"], input: { instant: "secret-instant", zone: ZONE }, error: "VALIDATION_ERROR", secret: "secret-instant" },
    ],
  },
);
