/**
 * The links between the changes of a proposal (`links.ts`). The property: for each set of dropped changes, the changes
 * that stay with their needs fit, and no grant names a dropped operation.
 */

import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK } from "../../test/apps.js";
import { HEALTH } from "../../test/code-samples.js";
import { appItemKey, applyAppChanges, diffApps, emptyApp, type AppChange } from "../changes.js";
import { checkApp } from "../check.js";
import type { AppManifest } from "../types.js";
import { changeNeeds, keptOf, neededByAll, withoutDropped } from "./links.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the links of a proposal") | 0]);

const CHANGES = diffApps(emptyApp(), READING_LIST);
const NEEDS = changeNeeds(CHANGES, emptyApp());

/** This function gives the position of the change that adds an item. */
const addOf = (changes: readonly AppChange[], list: string, key: string): number => changes.findIndex((change) => change.op === "add" && change.list === list && appItemKey(change.list, change.item) === key);
const setOf = (changes: readonly AppChange[], field: string): number => changes.findIndex((change) => change.op === "set" && change.field === field);
const allBut = (changes: readonly AppChange[], ...dropped: readonly number[]): Set<number> => new Set([...changes.keys()].filter((at) => !dropped.includes(at)));

/** This function applies the kept changes, as a decide does. */
function keepOnly(changes: readonly AppChange[], keep: ReadonlySet<number>, head = emptyApp()): AppManifest {
  const applied = applyAppChanges(head, keptOf(changes, keep));
  if (applied.tag === "err") throw new Error(JSON.stringify(applied.error));
  return withoutDropped(applied.value, changes, keep);
}

describe("the links between the changes of a proposal", () => {
  it("give a view its table and its operation, and each change the identity of a new app", () => {
    const always = neededByAll(CHANGES, emptyApp());
    expect(always.map((at) => (CHANGES[at] as { field: string }).field).sort()).toEqual(["name", "owner", "title", "version"]);
    const [books, view, operation, reader, grant] = [addOf(CHANGES, "shapes", "books"), addOf(CHANGES, "shapes", "long-books"), addOf(CHANGES, "operations", "books.long"), addOf(CHANGES, "roles", "reader"), addOf(CHANGES, "grants", "reader")] as const;
    const sorted = (...those: number[]): number[] => [...always, ...those].sort((a, b) => a - b);
    expect(NEEDS[books]).toEqual(sorted());
    expect(NEEDS[view]).toEqual(sorted(books, operation));
    expect(NEEDS[operation]).toEqual(sorted(books, view));
    // A grant needs its role and not its operations, so a person drops a view and keeps the role.
    expect(NEEDS[grant]).toEqual(sorted(reader));
    // An app with a name needs no change of its identity.
    expect(neededByAll(diffApps(STOCK, { ...STOCK, identity: { ...STOCK.identity, title: "Parts" } }), STOCK)).toEqual([]);
  });

  it("let a person drop any changes: the rest with its needs fits, and no grant names a dropped operation", () => {
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.subarray([...CHANGES.keys()]), (dropped) => {
          const out = new Set(dropped);
          const keep = new Set([...CHANGES.keys()].filter((at) => !out.has(at) && !NEEDS[at]!.some((need) => out.has(need))));
          const manifest = keepOnly(CHANGES, keep);
          const kept = (list: string): unknown[] => CHANGES.flatMap((change, at) => (keep.has(at) && change.op === "add" && change.list === list ? [appItemKey(change.list, change.item)] : []));
          // Each kept item is in the manifest, in the order of the proposal.
          expect(manifest.shapes.map((shape) => shape.name)).toEqual(kept("shapes"));
          expect(manifest.operations.map((operation) => operation.name)).toEqual(kept("operations"));
          // A manifest with a shape and a role passes the check of the format.
          if (manifest.shapes.length > 0 && manifest.access.roles.length > 0) expect(checkApp(manifest).problems).toEqual([]);
        }),
        { seed, numRuns: 200 },
      );
    }
  });

  it("put an add after the nearest item that stays, and leave each other add as it is", () => {
    const [view, next] = [addOf(CHANGES, "shapes", "long-books"), addOf(CHANGES, "shapes", "books-by-status")];
    expect(keptOf(CHANGES, new Set([next]))).toEqual([{ ...CHANGES[next], after: null }]);
    expect(keptOf(CHANGES, allBut(CHANGES, view)).find((change) => change.op === "add" && appItemKey(change.list, change.item) === "books-by-status")).toMatchObject({ op: "add", after: "books" });
    expect(keptOf(CHANGES, new Set(CHANGES.keys()))).toEqual(CHANGES);
  });

  it("stop at a bad document whose adds make a circle", () => {
    const add = (name: string, after: string): AppChange => ({ op: "add", list: "shapes", after, item: { name, kind: "list", version: 1 } });
    expect(keptOf([add("a", "b"), add("b", "a"), add("c", "a")], new Set([2]))).toHaveLength(1);
  });

  it("take only a dropped operation out of a grant: an operation of the app stays", () => {
    const wider: AppManifest = { ...STOCK, operations: [...STOCK.operations, { name: "orders.late", output: "low-parts", reads: ["orders"] }], access: { ...STOCK.access, grants: [STOCK.access.grants[0]!, { role: "reader", operations: ["parts.low", "orders.late"] }] } };
    const changes = diffApps(STOCK, wider);
    expect(keepOnly(changes, allBut(changes, addOf(changes, "operations", "orders.late")), STOCK).access.grants).toEqual(STOCK.access.grants);
    expect(keepOnly(changes, new Set(changes.keys()), STOCK)).toEqual(wider);
  });

  it("give the line of a power the shapes and the operations that it names, and give a dependency nothing", () => {
    const wider: AppManifest = {
      ...STOCK,
      shapes: [...STOCK.shapes, { name: "notes", kind: "table", version: 1, stored: true }],
      operations: [...STOCK.operations, { name: "notes.sweep", writes: ["orders"] }],
      needs: { powers: { search: ["parts"], pages: ["parts", "notes"], schedules: ["notes.sweep"], teleport: ["notes"] } as AppManifest["needs"]["powers"], apps: [{ name: "tags", version: "^1.0.0" }] },
    };
    const changes = diffApps(STOCK, wider);
    const needs = changeNeeds(changes, STOCK);
    expect(needs[setOf(changes, "powers.pages")]).toEqual([addOf(changes, "shapes", "notes")]);
    expect(needs[setOf(changes, "powers.schedules")]).toEqual([addOf(changes, "operations", "notes.sweep")]);
    expect(needs[setOf(changes, "powers.teleport")]).toEqual([]);
    expect(needs[addOf(changes, "apps", "tags")]).toEqual([]);
  });

  it("give an install and an upgrade step their operation, and a step its shape", () => {
    const wider: AppManifest = {
      ...STOCK,
      shapes: [...STOCK.shapes, { name: "notes", kind: "table", version: 2, stored: true }],
      operations: [...STOCK.operations, { name: "notes.move", writes: ["notes"] }, { name: "notes.start" }],
      lifecycle: { install: "notes.start", upgrades: [{ shape: "notes", from: 1, to: 2, step: "notes.move" }], remove: "archive" },
    };
    const changes = diffApps(STOCK, wider);
    const needs = changeNeeds(changes, STOCK);
    expect(needs[setOf(changes, "install")]).toEqual([addOf(changes, "operations", "notes.start")]);
    expect(needs[addOf(changes, "upgrades", "notes@1")]).toEqual([addOf(changes, "shapes", "notes"), addOf(changes, "operations", "notes.move")]);
  });

  it("give a component its procedures, and a procedure its operation", () => {
    const changes = diffApps(emptyApp(), HEALTH);
    const needs = changeNeeds(changes, emptyApp());
    const [component, procedure, operation] = [addOf(changes, "components", "health-card"), addOf(changes, "procedures", "health.read"), addOf(changes, "operations", "health.read")];
    expect(needs[procedure]).toContain(operation);
    expect(needs[component]).toEqual(expect.arrayContaining([procedure, operation]));
  });
});
