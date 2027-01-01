/** The size budget of each entry for a page: the packages and the parts of this package that it loads, and its bytes. */

import { describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };
import { gzipBytesOf, loadsOf } from "../test/bundles.js";

/** The packages of each entry, and the most bytes of the entry with its packages, minified and compressed. */
const ENTRIES: Readonly<Record<string, { readonly packages: readonly string[]; readonly most: number }>> = {
  access: { packages: ["@mark1russell7/coeval/query", "@mark1russell7/optional/read", "@procedures/access/rights"], most: 7_000 },
  faults: { packages: [], most: 2_500 },
  time: { packages: ["@mark1russell7/optional/read", "@mark1russell7/rigor-generators"], most: 7_600 },
  frames: { packages: ["@mark1russell7/optional/read", "@mark1russell7/rigor-generators", "@mark1russell7/text/base64", "@mark1russell7/text/search"], most: 7_000 },
  "query-text": { packages: ["@mark1russell7/text/english"], most: 1_500 },
  entries: { packages: ["@mark1russell7/coeval/query", "@mark1russell7/optional/read", "@mark1russell7/rigor-generators", "@mark1russell7/text/base64"], most: 12_000 },
  define: { packages: ["@mark1russell7/coeval/query", "@mark1russell7/optional/read", "@mark1russell7/rigor-generators"], most: 7_000 },
};

/** The parts that a page must not load: the schemas, the adapters and the procedures. */
const HEAVY = /src\/(catalog\/(schema|algebra|index)|contract\/(index|datastore)|telemetry|module|(access|define|faults)\/procedures)\.ts$/;

describe.each(Object.entries(ENTRIES))("the entry ./%s", (name, { packages, most }) => {
  const entry = `src/${name}/index.ts`;

  it("loads its own packages only, and no schema, adapter or procedure", async () => {
    const loads = await loadsOf(entry);
    expect(loads.packages).toEqual(packages);
    expect(loads.files.filter((file) => HEAVY.test(file))).toEqual([]);
  });

  it("is in its size budget, and has no import of Node.js", async () => {
    // Without the platform of Node.js, a `node:` import stops the build
    expect(await gzipBytesOf(entry)).toBeLessThan(most);
  });

  it("is a browser entry of the package", () => {
    expect(manifest.client.browser).toContain(`./${name}`);
    expect(Object.keys(manifest.exports)).toContain(`./${name}`);
  });
});

it("sees the schemas of ./catalog, so the reader of a bundle sees a heavy part when an entry has one", async () => {
  const { files, packages } = await loadsOf("src/catalog/index.ts");
  expect(files.filter((file) => HEAVY.test(file))).not.toEqual([]);
  expect(packages).toContain("zod");
  expect(await gzipBytesOf("src/catalog/index.ts")).toBeGreaterThan(7_000);
});
