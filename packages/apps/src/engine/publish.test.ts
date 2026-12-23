/**
 * The plain functions of a publish (`publish.ts`).
 *
 * - (a) The new needs of a draft are the needs that the live version does not have, and no more. The same manifest has none.
 * - (b) A picture is only a path of the host to an image. Each address with a host or a `..` segment is refused.
 */

import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STOCK } from "../../test/apps.js";
import type { AppManifest, AppNeeds } from "../types.js";
import { cardOf, iconProblem, needKeys, newNeeds, pictureProblem, unnamedNeeds } from "./publish.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the needs and the card of a publish") | 0]);

const line = fc.uniqueArray(fc.constantFrom("parts", "orders", "low-parts"), { minLength: 1 });
const needsArb: fc.Arbitrary<AppNeeds> = fc.record(
  {
    powers: fc.record({ pages: line, search: line, comments: line }, { requiredKeys: [] }),
    apps: fc.uniqueArray(fc.record({ name: fc.constantFrom("seeds", "tools"), version: fc.constantFrom("^1.0.0", "*", "~2.1.0") }), { selector: (app) => app.name }),
    rights: fc.uniqueArray(fc.constantFrom("tables.read", "tables.write")),
  },
  { requiredKeys: ["powers", "apps"] },
) as fc.Arbitrary<AppNeeds>;
const withNeeds = (needs: AppNeeds): AppManifest => ({ ...STOCK, needs });

describe("the new needs of a publish", () => {
  it("(a) are the needs of the draft that the live version does not have", () => {
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(needsArb, fc.option(needsArb, { nil: null }), (draftNeeds, liveNeeds) => {
          const draft = withNeeds(draftNeeds);
          const live = liveNeeds === null ? null : withNeeds(liveNeeds);
          const added = newNeeds(draft, live);
          const had = new Set(live === null ? [] : needKeys(live.needs));
          expect(added).toEqual(needKeys(draft.needs).filter((key) => !had.has(key)));
          expect(newNeeds(draft, draft)).toEqual([]);
          // A publish that names each new need passes. A publish that leaves out one of them names it in the answer.
          expect(unnamedNeeds(added, added)).toEqual([]);
          if (added.length > 0) expect(unnamedNeeds(added, added.slice(1))).toEqual([{ key: added[0], message: expect.stringContaining(JSON.stringify(added[0])) }]);
        }),
        { seed, numRuns: 200 },
      );
    }
  });

  it("have a key for each name of a power line, each app with its range and each right", () => {
    expect(needKeys({ powers: { search: ["parts", "orders"] }, apps: [{ name: "seeds", version: "*" }], rights: ["tables.read"] })).toEqual(["power:search:parts", "power:search:orders", "app:seeds@*", "right:tables.read"]);
  });

  it("count a wider version range of an app and a wider power line as a new need", () => {
    const live = withNeeds({ powers: { search: ["parts"] }, apps: [{ name: "seeds", version: "^1.0.0" }] });
    expect(newNeeds(withNeeds({ powers: { search: ["parts", "orders"] }, apps: [{ name: "seeds", version: "*" }] }), live)).toEqual(["power:search:orders", "app:seeds@*"]);
  });
});

describe("the card of a shared link", () => {
  const last = { title: "Old", icon: "📦", picture: "/files/old.png" };

  it("takes the title of the manifest, and keeps the last icon and picture when the input has none", () => {
    expect(cardOf(STOCK, {}, last)).toEqual({ card: { title: "Stock", icon: "📦", picture: "/files/old.png" } });
    expect(cardOf(STOCK, { icon: null, picture: "/files/new.webp" }, last)).toEqual({ card: { title: "Stock", icon: null, picture: "/files/new.webp" } });
    expect(cardOf(STOCK, {}, null)).toEqual({ card: { title: "Stock", icon: null, picture: null } });
  });

  it("gives the pointer of each bad part", () => {
    expect(cardOf(STOCK, { icon: "abc", picture: "x" }, null)).toEqual({ problems: [{ pointer: "/icon", message: expect.stringContaining("one or two characters") }, { pointer: "/picture", message: expect.stringContaining("is a path of the host") }] });
  });

  it("accepts an icon of one or two characters with no space", () => {
    for (const good of ["📦", "S", "👩‍🔬", "AB"]) expect(iconProblem(good), good).toBeUndefined();
    for (const bad of ["", " ", "A B", "ABC", "\u0007", "\u0301".repeat(20)]) expect(iconProblem(bad), JSON.stringify(bad)).toBeDefined();
  });

  it("(b) refuses each picture with a host, a scheme or a .. segment", () => {
    const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.array(segment, { minLength: 1, maxLength: 4 }), fc.constantFrom("png", "jpg", "webp"), fc.constantFrom("https://example.org", "//example.org", "http:", "javascript:"), (parts, extension, start) => {
          const path = `/${parts.join("/")}.${extension}`;
          expect(pictureProblem(path)).toBeUndefined();
          expect(pictureProblem(`${start}${path}`)).toBeDefined();
          expect(pictureProblem(`/${parts[0]}/../${parts.join("/")}.${extension}`)).toBeDefined();
          expect(pictureProblem(path.replace(/\.\w+$/, ".svg"))).toBeDefined();
          expect(pictureProblem(`/${"a".repeat(300)}.png`)).toBeDefined();
        }),
        { seed, numRuns: 200 },
      );
    }
  });
});
