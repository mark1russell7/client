/**
 * The tests of the generated procedures of the other entries of `@mark1russell7/algebra`: civil time in a time zone and
 * daily windows (`/clock`), cron schedules (`/cron`), opening hours (`/opening-hours`) and the chance that copies send
 * (`/availability`). Each procedure gives the value of the function of its entry, through JSON.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import * as availability from "@mark1russell7/algebra/availability";
import * as clock from "@mark1russell7/algebra/clock";
import * as cron from "@mark1russell7/algebra/cron";
import * as openingHours from "@mark1russell7/algebra/opening-hours";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { algebraAvailabilityManifest, algebraClockManifest, algebraCronManifest, algebraModule, algebraOpeningHoursManifest } from "./module.js";

const registry = createRegistry(algebraModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["algebra", ...(name.includes(".") ? name.split(".") : ["clock", name])];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (_key, item: unknown) => (typeof item === "bigint" ? String(item) : item))) as unknown;

const HOUR = 3_600_000;
const ZONE = "America/New_York";
/** Noon UTC of 8 March 2026. The clocks of New York go from 02:00 to 03:00 on this day. */
const SPRING = Date.UTC(2026, 2, 8, 12);
/** Noon UTC of 1 November 2026. The clocks of New York show 01:30 two times on this day. */
const AUTUMN = Date.UTC(2026, 10, 1, 12);
const TWO_TIMES = Date.UTC(2026, 10, 1, 1, 30);
const night: clock.TimeWindow = { zone: ZONE, start: "22:00", end: "06:30" };
/** Open from Monday to Friday, and closed on the days of the calendar `PH`. */
const shop: clock.Schedule = { zone: ZONE, rules: [{ days: [1, 2, 3, 4, 5], times: [{ start: "09:00", end: "17:00" }] }, { holidays: ["PH"], off: true }] };
const HOLIDAYS = { PH: ["2026-03-09"] };
const monthly: clock.Recurrence = { start: "2026-01-31", every: 1, unit: "month" };
const NANOS = clock.instantNanos("2026-12-03T10:04:05.000000001-05:00")!;

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  addDays: [{ date: "2026-02-27", days: 2 }, clock.addDays("2026-02-27", 2)],
  addMonths: [{ date: "2027-01-31", months: 1 }, "2027-02-28"],
  dateOf: [{ instant: SPRING, zone: ZONE }, clock.dateOf(SPRING, ZONE)],
  dateOfDay: [{ day: 0 }, "1970-01-01"],
  dayNumber: [{ date: "1970-01-02" }, 1],
  dayText: [{ instant: SPRING, options: { zone: ZONE, weekday: true, year: true, clock: true } }, clock.dayText(SPRING, { zone: ZONE, weekday: true, year: true, clock: true })],
  daysBetween: [{ from: "2026-02-27", to: "2026-03-01" }, 2],
  inSchedule: [{ instant: SPRING + 26 * HOUR, schedule: shop, calendars: HOLIDAYS }, clock.inSchedule(SPRING + 26 * HOUR, shop, HOLIDAYS)],
  instantNanos: [{ text: "2026-12-03T10:04:05.000000001-05:00" }, NANOS],
  instantText: [{ nanos: String(NANOS), offsetMinutes: -300 }, clock.instantText(NANOS, -300)],
  monthOf: [{ at: SPRING, zone: ZONE }, clock.monthOf(SPRING, ZONE)],
  nextOccurrence: [{ rule: monthly, date: "2026-02-01" }, clock.nextOccurrence(monthly, "2026-02-01")],
  nextScheduleBoundary: [{ instant: SPRING, schedule: shop, calendars: HOLIDAYS }, clock.nextScheduleBoundary(SPRING, shop, HOLIDAYS)],
  occurrence: [{ rule: monthly, n: 2 }, clock.occurrence(monthly, 2)],
  occurrencesBetween: [{ rule: monthly, from: "2026-01-01", to: "2026-12-31", limit: 3 }, clock.occurrencesBetween(monthly, "2026-01-01", "2026-12-31", 3)],
  recurrenceProblems: [{ rule: { ...monthly, every: 0 } }, clock.recurrenceProblems({ ...monthly, every: 0 })],
  scheduleProblems: [{ schedule: { ...shop, zone: "Not/AZone" } }, clock.scheduleProblems({ ...shop, zone: "Not/AZone" })],
  scheduleSpans: [{ from: SPRING, to: SPRING + 96 * HOUR, schedule: shop, calendars: HOLIDAYS }, clock.scheduleSpans(SPRING, SPRING + 96 * HOUR, shop, HOLIDAYS)],
  utcText: [{ instant: SPRING, form: "rfc3339-ms" }, "2026-03-08T12:00:00.000Z"],
  wallInstant: [{ text: "2026-12-03 10:04", zone: ZONE }, clock.wallInstant("2026-12-03 10:04", ZONE)],
  wallText: [{ instant: SPRING, zone: ZONE }, clock.wallText(SPRING, ZONE)],
  weekdayOfDate: [{ date: "2026-03-08" }, 0],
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

  it("skip a holiday, whose dates the caller gives", async () => {
    const boundary = (calendars: unknown): Promise<{ at: number; opens: boolean }> => call("nextScheduleBoundary", { instant: SPRING, schedule: shop, calendars });
    expect((await boundary(HOLIDAYS)).at - (await boundary({ PH: [] })).at).toBe(24 * HOUR);
  });

  it("give null for a name that is no time zone, and refuse an instant that is no number", async () => {
    expect(await call("localTime", { instant: SPRING, zone: "Not/AZone" })).toBeNull();
    await expect(call("localTime", { instant: "today", zone: ZONE })).rejects.toThrow(/instant/);
  });
});

const WEEKDAYS: cron.Cron = (cron.parseCron("30 9 * * MON-FRI") as cron.CronParsed).cron;
/** Two copies in one region. Each one has its own host. */
const PLACEMENT: availability.Placement = { causes: [{ id: "region", down: 0.01 }], copies: [{ id: "a", needs: ["region"], down: 0.1 }, { id: "b", needs: ["region"], down: 0.1, wait: 5 }] };
const HOURS_TEXT = "Mo-Fr 08:00-12:00,13:00-17:00; PH off; Mo[1] 09:00-10:00";

/** One call of each procedure of the three smaller entries: the input, and the value of the function of the home. */
const MORE: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "availability.neverDownChances": [{ placement: PLACEMENT }, availability.neverDownChances(PLACEMENT)],
  "availability.placementProblems": [{ placement: { ...PLACEMENT, causes: [] } }, availability.placementProblems({ ...PLACEMENT, causes: [] })],
  "availability.sendChance": [{ placement: PLACEMENT, query: { within: 1 } }, availability.sendChance(PLACEMENT, { within: 1 })],
  "cron.dueFire": [{ schedules: [{ cron: WEEKDAYS, zone: ZONE }], since: SPRING, now: SPRING + 168 * HOUR }, cron.dueFire([{ cron: WEEKDAYS, zone: ZONE }], SPRING, SPRING + 168 * HOUR)],
  "cron.fireTimes": [{ cron: WEEKDAYS, from: SPRING, until: SPRING + 168 * HOUR, options: { zone: ZONE } }, cron.fireTimes(WEEKDAYS, SPRING, SPRING + 168 * HOUR, { zone: ZONE })],
  "cron.firstFire": [{ schedules: [{ cron: WEEKDAYS, zone: ZONE }, { cron: WEEKDAYS }], after: SPRING }, cron.firstFire([{ cron: WEEKDAYS, zone: ZONE }, { cron: WEEKDAYS }], SPRING)],
  "cron.lastFire": [{ cron: WEEKDAYS, at: SPRING }, cron.lastFire(WEEKDAYS, SPRING)],
  "cron.nextFire": [{ cron: WEEKDAYS, after: SPRING }, cron.nextFire(WEEKDAYS, SPRING)],
  "cron.parseCron": [{ text: "61 * * * *" }, cron.parseCron("61 * * * *")],
  "openingHours.parseOpeningHours": [{ text: HOURS_TEXT, zone: ZONE }, openingHours.parseOpeningHours(HOURS_TEXT, ZONE)],
};

describe("the generated procedures of the entries availability, cron and opening-hours", () => {
  const manifests = [algebraAvailabilityManifest, algebraCronManifest, algebraOpeningHoursManifest];

  it.each(Object.entries(MORE))("algebra.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure and a procedure for each function, with no effect", () => {
    const procedures = manifests.flatMap((manifest) => manifest.procedures);
    expect(procedures.map(({ path }) => path.slice(1).join(".")).sort()).toEqual(Object.keys(MORE).sort());
    const functions = [availability, cron, openingHours].flatMap((entry) => Object.entries(entry).filter(([, value]) => typeof value === "function").map(([name]) => name));
    expect(procedures.map(({ name }) => name).sort()).toEqual(functions.sort());
    for (const { effects } of procedures) expect(effects).toEqual({ reads: [], writes: [] });
  });

  it("take the opening hours of a text to the next time that the place opens, with only calls", async () => {
    const { schedule, problems } = await call<openingHours.OpeningHoursResult>("openingHours.parseOpeningHours", { text: HOURS_TEXT, zone: ZONE });
    expect(problems).toHaveLength(1);
    expect(await call("nextScheduleBoundary", { instant: SPRING, schedule })).toEqual({ at: Date.UTC(2026, 2, 9, 12), opens: true });
  });

  it("give a fire time after its instant, for each schedule of a minute and an hour", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 59 }), fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 500 }), async (minute, hour, hours) => {
        const after = SPRING + hours * HOUR;
        const { cron: schedule } = await call<cron.CronParsed>("cron.parseCron", { text: `${minute} ${hour} * * *` });
        const next = await call<number>("cron.nextFire", { cron: schedule, after });
        expect(next).toBe(cron.nextFire(schedule, after));
        expect(next).toBeGreaterThan(after);
        expect([new Date(next).getUTCHours(), new Date(next).getUTCMinutes()]).toEqual([hour, minute]);
      }),
      { seed: seedOf("algebra: cron"), numRuns: 100 },
    );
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
