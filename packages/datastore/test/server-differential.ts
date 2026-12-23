/** The differential test of a store with a real server. The server must give the rows of the reference, and its list must name each known difference. */

import { expect, it } from "vitest";
import { runDifferential, shownDifferences, type Contender } from "../src/testing/index.js";

/** The seeds of a run on a server. Each case makes and fills a new place, so a run has fewer cases than a run with no server. */
const SEEDS = Array.from({ length: 25 }, (_none, index) => index);

/** This function adds the two tests of a contender. */
export function itAgreesWithTheReference(contender: Contender): void {
  it("gives the documents and the rows of the reference for random definitions, documents and queries", { timeout: 300_000 }, async () => {
    const { queries, rows, findings } = await runDifferential([contender], { seeds: SEEDS });
    expect(findings.slice(0, 5)).toEqual([]);
    expect(rows).toBeGreaterThan(queries);
  });

  it("shows each known difference that its capability list names, and no other one", { timeout: 60_000 }, async () => {
    const { shown, named, findings } = await shownDifferences(contender);
    expect({ shown, findings }).toEqual({ shown: named, findings: [] });
  });
}
