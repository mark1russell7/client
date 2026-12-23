/**
 * The properties of the engine with a store in memory.
 *
 * - (a) After each list of calls, the replay of the versions to the head gives the manifest of the record, and the counts of the record are the counts of the documents.
 * - (b) Of some saves that read one save, one save writes. No write is lost, and each other caller gets `CONFLICT`.
 * - (c) A write that loses the race against a write that it does not depend on goes through at the next try.
 */

import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK, titled } from "../../test/apps.js";
import { memoryAppStore, testHost, type MemoryAppStore } from "../../test/engine.js";
import type { AppManifest } from "../types.js";
import { emptyApp } from "../changes.js";
import { historyOf, manifestAt, type AppStore } from "./index.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the engine") | 0]);

/** This function gives the reading list as the app `stock`, so each manifest of the lists is a save of one app. */
const MANIFESTS: readonly AppManifest[] = [STOCK, titled("Parts"), titled("Bins", { ...READING_LIST, identity: { ...READING_LIST.identity, name: "stock" } })];

const step = fc.record({
  operation: fc.constantFrom("save", "propose", "decide", "publish", "unpublish", "remove", "restore"),
  manifest: fc.constantFrom(...MANIFESTS),
  who: fc.constantFrom("ana", "ben", "agent:ben"),
  number: fc.integer({ min: 1, max: 4 }),
  drop: fc.array(fc.nat(30), { maxLength: 3 }),
  /** The distance between the number that the caller read and the number of the store. */
  late: fc.constantFrom(0, 0, 0, 0, 1),
});

/** This function gives a store whose calls take a different number of turns, so the calls of two callers mix. */
const slow = (store: MemoryAppStore, turns: readonly number[]): AppStore => {
  let at = 0;
  const wait = async (): Promise<void> => {
    for (let left = turns[at++ % turns.length]!; left > 0; left--) await Promise.resolve();
  };
  const after = <A extends unknown[], T>(run: (...input: A) => T) => async (...input: A): Promise<Awaited<T>> => (await wait(), await run(...input));
  return { app: after(store.app), apps: after(store.apps) as AppStore["apps"], versions: after(store.versions) as AppStore["versions"], proposals: after(store.proposals) as AppStore["proposals"], commit: after(store.commit) };
};

/** This function checks that the record of the app agrees with its documents. */
function expectAgreement(store: MemoryAppStore): void {
  const record = store.records.get("garden/stock");
  if (record === undefined) return;
  const docs = historyOf([...store.versionDocs.values()], [...store.proposalDocs.values()]);
  expect(docs.versions.map(({ version }) => version)).toEqual(Array.from({ length: record.head }, (_none, index) => index + 1));
  expect(manifestAt(docs, record.head)).toEqual({ manifest: record.manifest ?? emptyApp() });
  expect([docs.proposals.length, docs.proposals.filter((doc) => doc.decided === undefined).length]).toEqual([record.proposals, record.open]);
  if (record.live !== null) expect(manifestAt(docs, record.live.version)).toEqual({ manifest: record.live.manifest });
}

describe("the engine", () => {
  it("(a) keeps the record of an app and its documents in agreement", async () => {
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.array(step, { maxLength: 14 }), async (steps) => {
          const host = testHost();
          for (const { operation, manifest, who, number, drop, late } of steps) {
            const record = host.store.records.get("garden/stock");
            const [rev, head] = [(record?.rev ?? 0) - late, (record?.head ?? 0) - late];
            const known = record?.manifest !== null && record !== undefined && record.removed === null;
            const count = host.store.proposalDocs.get(`garden/stock/${number}`)?.changes.length ?? 0;
            const inputs: Record<typeof operation, object> = {
              save: { manifest, ...(known && rev >= 0 ? { rev } : {}) },
              propose: { manifest, ...(known && head >= 0 ? { base: head } : {}) },
              decide: { number, head: Math.max(0, head), keep: Array.from({ length: count }, (_none, at) => at).filter((at) => !drop.includes(at)) },
              publish: { head: Math.max(0, head), needs: ["power:search:parts"] },
              unpublish: { version: record?.live?.version ?? 1 },
              remove: { rev: Math.max(0, rev) },
              restore: { rev: Math.max(0, rev) },
            };
            const before = host.store.writes.length;
            const answer = await host.call(operation, operation === "save" ? inputs.save : { name: "stock", ...inputs[operation] }, who);
            // An answer that is good is one write, and a refusal is none.
            expect(host.store.writes.length - before).toBe(answer.ok ? 1 : 0);
            expectAgreement(host.store);
          }
        }),
        { seed, numRuns: 80 },
      );
    }
  });

  it("(b) lets one of some saves over one save write", async () => {
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 2, max: 5 }), fc.array(fc.nat(6), { minLength: 1, maxLength: 12 }), async (count, turns) => {
          const store = memoryAppStore();
          const host = testHost({ store: slow(store, turns) });
          await host.call("save", { manifest: STOCK });
          const answers = await Promise.all(Array.from({ length: count }, (_none, index) => host.call("save", { manifest: titled(`Title ${index}`), rev: 1 })));
          const good = answers.flatMap((answer, index) => (answer.ok ? [index] : []));
          expect(good).toHaveLength(1);
          expect(answers.filter((answer) => !answer.ok).map((answer) => [answer.code, answer.rev])).toEqual(Array.from({ length: count - 1 }, () => ["CONFLICT", 2]));
          expect(store.records.get("garden/stock")?.manifest).toEqual(titled(`Title ${good[0]}`));
          expectAgreement(store);
        }),
        { seed, numRuns: 60 },
      );
    }
  });

  it("(c) keeps two proposals that come at one time", async () => {
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.array(fc.nat(6), { minLength: 1, maxLength: 12 }), async (turns) => {
          const store = memoryAppStore();
          const host = testHost({ store: slow(store, turns) });
          await host.call("save", { manifest: STOCK });
          const answers = await Promise.all(["Bins", "Boxes"].map((title) => host.call("propose", { name: "stock", base: 1, manifest: titled(title) })));
          expect(answers.map(({ number }) => number).sort()).toEqual([1, 2]);
          expectAgreement(store);
        }),
        { seed, numRuns: 60 },
      );
    }
  });
});
