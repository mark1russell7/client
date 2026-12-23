/** The versions and the proposals of an app (`history.ts`), and the linear walks of the change algebra that they use. */

import { changeWords, firstChanges } from "@mark1russell7/coeval/versions";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK, titled } from "../../test/apps.js";
import { APP_CHANGES, appChangesFit, appChangeText, applyAppChanges, diffApps, emptyApp, inverseOf, type AppChange } from "../changes.js";
import { checkApp } from "../check.js";
import { historyOf, historyRows, manifestAt, openChecks, proposalDoc, versionDoc } from "./history.js";
import { changeNeeds, keptOf } from "./links.js";
import type { AppManifest } from "../types.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the history") | 0]);
/** The check of the format, in the form of the engine. */
const formatCheck = (manifest: AppManifest) => checkApp(manifest, { source: "saved" }).problems.map(({ pointer, message, code }) => ({ pointer, message, code }));

const AT = "2026-12-01T00:00:00.000Z";

const first = versionDoc("stock", 1, firstChanges(APP_CHANGES, STOCK), "ana", AT);
const second = versionDoc("stock", 2, diffApps(STOCK, titled("Parts")), "ben", AT);

describe("the history of an app", () => {
  it("puts the documents in the order of their numbers, and gives the head and the manifest of each version", () => {
    const docs = historyOf([second, first], []);
    expect(docs.head).toBe(2);
    expect(docs.versions.map(({ version }) => version)).toEqual([1, 2]);
    expect([0, 1, 2].map((version) => manifestAt(docs, version))).toEqual([{ manifest: emptyApp() }, { manifest: STOCK }, { manifest: titled("Parts") }]);
    expect(manifestAt(docs, 3)).toEqual({ problem: "version 3 is missing" });
    expect(historyOf([], [])).toEqual({ versions: [], proposals: [], head: 0 });
  });

  it("gives the words of each change of the algebra of coeval, for a list that fits", () => {
    for (const [before, after] of [[emptyApp(), STOCK], [STOCK, titled("Parts")], [STOCK, READING_LIST], [READING_LIST, STOCK]] as const) {
      const changes = diffApps(before, after);
      expect(changes.map((change) => appChangeText(change))).toEqual(changeWords(APP_CHANGES, before, changes));
    }
  });

  it("gives the rows: the newest version first, and each open proposal before each decided one", () => {
    const open = proposalDoc("stock", 2, 2, diffApps(titled("Parts"), titled("Bins")), "agent:ben", AT, "a better title");
    const done = { ...proposalDoc("stock", 3, 1, diffApps(STOCK, titled("Parts")), "agent:ben", AT, ""), decisions: ["kept" as const], decided: { at: AT, by: "ana", version: 2 } };
    const rows = historyRows(historyOf([first, second], [done, open]), titled("Parts"));
    expect(rows.versions.map(({ version, by, words }) => [version, by, words.length])).toEqual([[2, "ben", 1], [1, "ana", first.changes.length]]);
    expect(rows.proposals).toEqual([
      { number: 2, base: 2, at: AT, by: "agent:ben", note: "a better title", words: ['Set the title from "Parts" to "Bins".'], decisions: ["open"], fits: [true], needs: [[]], always: [] },
      { number: 3, base: 1, at: AT, by: "agent:ben", note: "", words: ['Set the title from "Stock" to "Parts".'], decisions: ["kept"], decided: { at: AT, by: "ana", version: 2 } },
    ]);
  });

  it("tells that a change of an open proposal does not fit after the head moved", () => {
    const open = proposalDoc("stock", 1, 1, diffApps(STOCK, titled("Bins")), "agent:ben", AT, "");
    expect(historyRows(historyOf([first, second], [open]), titled("Parts")).proposals[0]?.fits).toEqual([false]);
  });
});

describe("the checks of an open proposal", () => {
  const changes = diffApps(emptyApp(), { ...READING_LIST, operations: [...READING_LIST.operations, { name: "books.move", reads: ["shelves"] }] });

  it("give each problem of the check to the change that gives the item", () => {
    const { checks, problems } = openChecks(changes, emptyApp(), formatCheck);
    const at = changes.findIndex((change) => change.op === "add" && change.list === "operations" && (change.item as { name: string }).name === "books.move");
    expect(checks.flatMap((found, position) => (found.length > 0 ? [[position, found.map(({ code }) => code)]] : []))).toEqual([[at, ["unknown-shape"]]]);
    expect(problems).toEqual([]);
  });

  it("give a problem with no change of its own to the proposal", () => {
    const bad = [{ pointer: "", message: "The app has no name of this host.", code: "host" }, { pointer: "/shapes/99", message: "x", code: "host" }];
    expect(openChecks(changes, emptyApp(), () => bad)).toMatchObject({ problems: bad });
  });

  it("check only the changes that fit", () => {
    const seen: unknown[] = [];
    openChecks(diffApps(titled("Old"), titled("New")), STOCK, (manifest) => (seen.push(manifest), []));
    expect(seen).toEqual([STOCK]);
  });
});

describe("appChangesFit", () => {
  it("gives the answer of an apply of each list, and leaves the manifest as it is", () => {
    const manifests = [emptyApp(), STOCK, titled("Parts"), READING_LIST, { ...STOCK, shapes: STOCK.shapes.slice(1), operations: STOCK.operations.slice(1) }];
    const rename: AppChange = { op: "rename", list: "shapes", from: "parts", to: "bins" };
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.constantFrom(...manifests), fc.constantFrom(...manifests), fc.constantFrom(...manifests), fc.array(fc.array(fc.nat(60), { maxLength: 6 }), { maxLength: 6 }), (head, a, b, picks) => {
          const pool: AppChange[] = [...diffApps(a, b), rename, ...inverseOf(diffApps(a, b))];
          const lists = picks.map((pick) => pick.map((at) => pool[at % pool.length]!));
          const before = JSON.stringify(head);
          expect(appChangesFit(head, lists)).toEqual(lists.map((list) => applyAppChanges(head, list).tag === "ok"));
          expect(JSON.stringify(head)).toBe(before);
        }),
        { seed, numRuns: 300 },
      );
    }
  });

  it("agrees with the needs of the changes of a new app", () => {
    const changes = diffApps(emptyApp(), READING_LIST);
    const lists = changeNeeds(changes, emptyApp()).map((needs, at) => keptOf(changes, new Set([at, ...needs])));
    expect(appChangesFit(emptyApp(), lists).every(Boolean)).toBe(true);
  });
});
