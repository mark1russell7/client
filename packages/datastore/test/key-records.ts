/**
 * The model test of the records of a key store. The records in memory are the model, and each other `KeyRecords` must give
 * the same answers to the same steps.
 */

import fc from "fast-check";
import { expect } from "vitest";
import { pageMethod, type KeyRecords } from "../src/key/family.js";
import { memoryRecords } from "../src/key/memory.js";

/** The names of the model have characters with a different order in UTF-16, and the special characters of patterns. */
const NAMES = ["a", "a:1", "a:10", "a:2", "a%", "a*", "a?[b]", "b\\c", "\u00e9", "\uffee", "\u{1f331}", "z z", "../x", "A/b"];

const name = fc.constantFrom(...NAMES);
const write = fc.record({
  kind: fc.constant("write" as const),
  name,
  text: fc.option(fc.oneof(fc.string({ unit: "grapheme" }), fc.constantFrom("1", "2.5", "")), { nil: undefined, freq: 3 }),
  ms: fc.option(fc.constantFrom(1000, 5000), { nil: undefined }),
  expected: fc.constantFrom("none" as const, "current" as const, "null" as const, "old" as const),
});
const page = fc.record({
  kind: fc.constant("page" as const),
  prefix: fc.constantFrom("", "a", "a:1", "a*", "a?", "\u{1f331}", "zz"),
  after: fc.option(name, { nil: undefined }),
  limit: fc.integer({ min: 1, max: 5 }),
});
const pass = fc.record({ kind: fc.constant("pass" as const), ms: fc.constantFrom(500, 1000) });
const steps = fc.array(fc.oneof({ weight: 6, arbitrary: write }, { weight: 2, arbitrary: page }, { weight: 1, arbitrary: pass }), { minLength: 1, maxLength: 30 });

/** What a run of the model needs from a store. */
export interface RecordsUnderTest {
  readonly records: KeyRecords;
  /** This function lets a time in milliseconds pass for the store. */
  readonly pass?: (ms: number) => void;
  readonly close?: () => Promise<void> | void;
}

/** The options of the model test. */
export interface ModelOptions {
  readonly runs?: number;
  /** This field is `false` for a store with no time limits. */
  readonly expiry?: boolean;
}

/** This function checks the answers of new records against the model, for many lists of steps. */
export async function followsModel(create: () => RecordsUnderTest | Promise<RecordsUnderTest>, { runs = 60, expiry = true }: ModelOptions = {}): Promise<void> {
  await fc.assert(
    fc.asyncProperty(steps, async (list) => {
      const own = await create();
      let time = 1_000_000;
      const model = memoryRecords(() => time);
      /** An old version of a name, in the store and in the model. */
      const old = new Map<string, readonly [own: string, model: string]>();
      const storedText = async (records: KeyRecords, one: string): Promise<string | undefined> => (await records.read(one))?.text;
      try {
        for (const step of list) {
          if (step.kind === "pass") {
            time += step.ms;
            own.pass?.(step.ms);
          } else if (step.kind === "page") {
            const { kind: _kind, ...place } = step;
            const wanted = (await model.page!(place)).map((one) => [one.name, one.text]);
            expect((await pageMethod(own.records)!(place)).map((one) => [one.name, one.text])).toEqual(wanted);
            if (own.records.names !== undefined) expect(await own.records.names(place)).toEqual(wanted.map(([one]) => one));
          } else {
            const sides = [await own.records.read(step.name), await model.read(step.name)] as const;
            const known = old.get(step.name);
            const optionsOf = (side: 0 | 1) => ({
              ms: expiry ? step.ms : undefined,
              ...(step.expected === "null" && { expected: null }),
              ...(step.expected === "current" && { expected: sides[side]?.version ?? null }),
              ...(step.expected === "old" && known !== undefined && { expected: known[side] }),
            });
            expect(await own.records.write(step.name, step.text, optionsOf(0))).toBe(await model.write(step.name, step.text, optionsOf(1)));
            // A hash of an equal text is an equal version in some stores, so only a different text makes an old version.
            old.delete(step.name);
            const [before] = sides;
            if (before !== undefined && (await storedText(model, step.name)) !== before.text) old.set(step.name, [before.version, sides[1]!.version]);
          }
          for (const one of NAMES) expect(await storedText(own.records, one), one).toBe(await storedText(model, one));
        }
      } finally {
        await own.close?.();
      }
    }),
    { numRuns: runs, seed: 7 },
  );
}
