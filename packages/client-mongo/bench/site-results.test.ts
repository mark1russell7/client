import { describe, expect, it } from "vitest";
import { SITE_CASES, SITE_NUMBERS, siteNumberName } from "./site-numbers.js";
import { siteResultOf, siteRowsOf, type SiteRow } from "./site-results.js";
import { parseTenantCase } from "./tenant-cases.js";

const row = (over: Partial<SiteRow>): SiteRow => ({ arm: "store", case: "200-p2", driverHeld: true, writesPerSecond: 199, p99Ms: 20, ...over });

describe("the numbers of the site", () => {
  it("have one name each, and their cases are cases of the tenant bench", () => {
    expect(new Set(SITE_NUMBERS.map(siteNumberName)).size).toBe(SITE_NUMBERS.length);
    for (const id of SITE_CASES) expect(parseTenantCase(id).processes, id).toBeGreaterThan(0);
    expect(new Set(SITE_NUMBERS.map((number) => number.case))).toEqual(new Set(SITE_CASES));
  });

  it("give the median of the children of the case and the arm that kept their schedule", () => {
    const rows = [row({ p99Ms: 10 }), row({ p99Ms: 30 }), row({ p99Ms: 14 }), row({ p99Ms: 900, driverHeld: false }), row({ p99Ms: 5, arm: "partition" }), row({ p99Ms: 7, case: "200-p4" })];
    expect(siteResultOf({ case: "200-p2", arm: "store", stat: "p99" }, rows)).toEqual({ measured: { value: 14, unit: "ms", stat: "p99", samples: 3 } });
    expect(siteResultOf({ case: "200-p2", arm: "partition", stat: "rate" }, rows)).toEqual({ measured: { value: 199, unit: "per-second", stat: "rate", samples: 1 } });
  });

  it("fail with no child that kept its schedule, and with a p99 that is not finite", () => {
    const number = { case: "200-p2", arm: "store", stat: "p99" } as const;
    expect(() => siteResultOf(number, [row({ driverHeld: false })])).toThrow(/200-p2-store-p99: no child kept its schedule/);
    const lost = siteRowsOf(`${JSON.stringify(row({ p99Ms: Number.POSITIVE_INFINITY }))}\n`);
    expect(() => siteResultOf(number, lost)).toThrow(/no finite value/);
  });
});
