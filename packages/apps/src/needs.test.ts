/**
 * The tests of the rule of the needs: a proposal of an agent adds no need beyond the needs of the saved app.
 *
 * The properties generate needs and manifests. Their seeds come from `rigor-generators`, from the name of each test.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkApp } from "./check.js";
import { APP_RIGHTS } from "./families.js";
import { checkNeeds, extraCount, extraNeeds, extraNeedsText, hasExtraNeeds, leastNeeds, narrowed, NO_NEEDS } from "./needs.js";
import { APP_SCHEMA } from "./schema.js";
import type { AppManifest, AppNeeds } from "./types.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`apps needs: ${name}`), numRuns: 500 });

/** A manifest with a shape for each kind of power, so each need of `needsArb` passes the check. */
const BASE: AppManifest = {
  format: "app/1",
  identity: { name: "stock", title: "Stock", owner: "someone", version: "1.0.0" },
  shapes: [
    { name: "part", kind: "table", version: 1, stored: true, fields: [{ name: "name", type: "text" }] },
    { name: "note", kind: "document", version: 1 },
    { name: "scan", kind: "file", version: 1 },
    { name: "move", kind: "stream", version: 1 },
  ],
  operations: [{ name: "parts.add", input: "part", writes: ["part"] }, { name: "parts.count" }],
  access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["*"] }] },
  needs: { powers: {}, apps: [] },
  history: { keepDays: null },
  lifecycle: { upgrades: [], remove: "archive" },
};

const RANGES = ["^1.0.0", "^1.2.0", "*"];
const APPS = ["seeds", "search-box"];

/** The other apps that the check knows. */
const KNOWN = APPS.map((name) => ({ identity: { name }, needs: { apps: [] } }));

/** A line of a power: one or more of the names, or no line. */
const lineArb = (...names: string[]): fc.Arbitrary<string[]> => fc.subarray(names, { minLength: 1 });

const needsArb: fc.Arbitrary<AppNeeds> = fc.record(
  {
    powers: fc.record(
      {
        pages: lineArb("part", "note", "scan", "move"),
        versions: lineArb("part", "note", "scan"),
        events: lineArb("move"),
        search: lineArb("part", "note"),
        files: lineArb("scan"),
        schedules: lineArb("parts.add", "parts.count"),
      },
      { requiredKeys: [] },
    ),
    apps: fc.uniqueArray(fc.record({ name: fc.constantFrom(...APPS), version: fc.constantFrom(...RANGES) }), { maxLength: 2, selector: (app) => app.name }),
    rights: fc.uniqueArray(fc.constantFrom(...APP_RIGHTS), { maxLength: 4 }),
  },
  { requiredKeys: ["powers", "apps"] },
);

const withNeedsOf = (needs: AppNeeds): AppManifest => ({ ...BASE, needs });

/** This function gives each need as one text: the oracle of the properties, with its own count. */
const keysOf = (needs: AppNeeds): string[] => [
  ...Object.entries(needs.powers).flatMap(([power, names]) => (names as string[]).map((name) => `power ${power} ${name}`)),
  ...needs.apps.map((app) => `app ${app.name} ${app.version}`),
  ...(needs.rights ?? []).map((right) => `right ${right}`),
];

describe("extraNeeds and leastNeeds", () => {
  it("gives each need that the saved app does not have as extra, and only these", () => {
    fc.assert(
      fc.property(needsArb, needsArb, (needs, saved) => {
        const known = new Set(keysOf(saved));
        const extra = extraNeeds(withNeedsOf(needs), saved);
        expect(keysOf(extra)).toEqual(keysOf(needs).filter((key) => !known.has(key)));
        expect(extraCount(extra)).toBe(keysOf(extra).length);
        expect(hasExtraNeeds(extra)).toBe(keysOf(extra).length > 0);
      }),
      params("extra"),
    );
  });

  it("splits the needs into the least needs and the extra needs", () => {
    fc.assert(
      fc.property(needsArb, needsArb, (needs, saved) => {
        const known = new Set(keysOf(saved));
        const least = leastNeeds(withNeedsOf(needs), saved);
        expect(keysOf(least)).toEqual(keysOf(needs).filter((key) => known.has(key)));
        expect("rights" in least).toBe("rights" in needs);
      }),
      params("least"),
    );
  });

  it("keeps the check of an app that passes its check, and leaves it no extra need", () => {
    fc.assert(
      fc.property(needsArb, needsArb, (needs, saved) => {
        const manifest = withNeedsOf(needs);
        expect(checkApp(manifest, { apps: KNOWN }).problems).toEqual([]);
        const less = narrowed(manifest, saved);
        expect(checkApp(less, { apps: KNOWN }).problems).toEqual([]);
        expect(less).toEqual({ ...manifest, needs: leastNeeds(manifest, saved) });
        expect(hasExtraNeeds(extraNeeds(less, saved))).toBe(false);
      }),
      params("narrowed"),
    );
  });

  it("admits no need by a shape: other shapes and operations give the same extra needs", () => {
    fc.assert(
      fc.property(needsArb, needsArb, fc.subarray([...BASE.shapes]), (needs, saved, shapes) => {
        const manifest = withNeedsOf(needs);
        expect(extraNeeds({ ...manifest, shapes, operations: [] } as AppManifest, saved)).toEqual(extraNeeds(manifest, saved));
      }),
      params("shapes"),
    );
  });

  it("gives a new app and a removed app no need: each need is extra", () => {
    fc.assert(
      fc.property(needsArb, (needs) => {
        expect(keysOf(extraNeeds(withNeedsOf(needs)))).toEqual(keysOf(needs));
        expect(keysOf(leastNeeds(withNeedsOf(needs)))).toEqual([]);
        expect(leastNeeds(withNeedsOf(needs)).powers).toEqual(NO_NEEDS.powers);
      }),
      params("new app"),
    );
  });

  it("counts another version range of an app as extra, also a wider one", () => {
    const saved: AppNeeds = { powers: {}, apps: [{ name: "seeds", version: "^1.2.0" }] };
    const wider = withNeedsOf({ powers: {}, apps: [{ name: "seeds", version: "*" }] });
    expect(extraNeeds(wider, saved)).toEqual({ powers: {}, apps: [{ name: "seeds", version: "*" }], rights: [] });
    expect(leastNeeds(wider, saved).apps).toEqual([]);
    expect(hasExtraNeeds(extraNeeds(withNeedsOf(saved), saved))).toBe(false);
  });

  it("counts a new shape of a saved power, and a new right", () => {
    const saved: AppNeeds = { powers: { search: ["part"] }, apps: [], rights: ["tables.read"] };
    const more = withNeedsOf({ powers: { search: ["part", "note"] }, apps: [], rights: ["tables.read", "tables.write"] });
    expect(extraNeeds(more, saved)).toEqual({ powers: { search: ["note"] }, apps: [], rights: ["tables.write"] });
    expect(leastNeeds(more, saved)).toEqual(saved);
  });

  it("does not read a line from the prototype of the saved powers", () => {
    const needs = JSON.parse('{"powers":{"__proto__":["part"],"constructor":["note"]},"apps":[]}') as AppNeeds;
    const extra = extraNeeds(withNeedsOf(needs), NO_NEEDS);
    expect(extraCount(extra)).toBe(2);
    expect(Object.keys(extra.powers)).toEqual(["__proto__", "constructor"]);
    expect(extraCount(extraNeeds(withNeedsOf(needs), needs))).toBe(0);
  });

  it("has a rule for each kind of need of the schema of app/1", () => {
    // A new kind of need in the schema passes no agent until needs.ts has its rule: then add it to this list.
    const schema = APP_SCHEMA as unknown as { properties: { needs: { properties: Record<string, unknown> } } };
    expect(Object.keys(schema.properties.needs.properties).sort()).toEqual(["apps", "powers", "rights"]);
  });
});

describe("checkNeeds", () => {
  it("is ok with no extra need, and else gives the words of the refusal", () => {
    const saved = withNeedsOf({ powers: { search: ["part"] }, apps: [] });
    expect(checkNeeds(saved, saved.needs)).toEqual({ ok: true, least: saved.needs, extra: { powers: {}, apps: [], rights: [] } });
    const more = withNeedsOf({ powers: { search: ["part"], files: ["scan"] }, apps: [{ name: "seeds", version: "^1.0.0" }], rights: ["tables.write"] });
    const result = checkNeeds(more, saved.needs);
    expect(result).toMatchObject({ ok: false, least: saved.needs, extra: { powers: { files: ["scan"] } } });
    expect(result.message).toBe(
      'the power "files" for "scan", the app "seeds" at version "^1.0.0", the right "tables.write". An agent gives an app only the needs of the saved app. A new app and a removed app have none. A person adds a need.',
    );
    expect(result.message).toBe(extraNeedsText(result.extra));
  });
});
