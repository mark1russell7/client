/** The steps of a change of the definitions, as data. A small store of states does the steps. */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { documentCatalog, fieldRecord, formIn, NESTED } from "../../test/documents.js";
import { collectionOf, definitionSteps, recordOfIndex, type CollectionDefinition, type CollectionState, type DefinitionStep, type IndexDefinition } from "./steps.js";

/** This function does the steps on the states of the collections. */
function follow(have: ReadonlyMap<string, CollectionState>, steps: readonly DefinitionStep<{ readonly name: string }>[]): Map<string, CollectionState> {
  const states = new Map(have);
  const edit = (name: string, change: (state: CollectionState) => CollectionState): void => void states.set(name, change(states.get(name) ?? { indexes: [] }));
  for (const step of steps) {
    if (step.step === "make") {
      if (states.has(step.collection)) throw new Error("the collection is there");
      states.set(step.collection, { validator: step.validator, blocks: step.blocks, indexes: [] });
    } else if (step.step === "validate") edit(step.collection, (state) => ({ ...state, validator: step.validator }));
    else if (step.step === "resize") edit(step.collection, (state) => ({ ...state, blocks: step.blocks }));
    else if (step.step === "drop-index") edit(step.collection, (state) => ({ ...state, indexes: state.indexes.filter((name) => name !== step.name) }));
    else edit(step.collection, (state) => ({ ...state, indexes: [...state.indexes, ...step.indexes.map(({ name }) => name)] }));
  }
  return states;
}

const names = fc.uniqueArray(fc.constantFrom("a", "b", "c"), { maxLength: 3 });
const validators = fc.constantFrom({ type: "object" }, { type: "object", additionalProperties: false });
const sizes = fc.option(fc.record({ by: fc.constant("size" as const), bytes: fc.constantFrom(4096, 8192) }), { nil: undefined });
const collections = fc.uniqueArray(fc.record({ name: fc.constantFrom("x", "y"), validator: fc.option(validators, { nil: undefined }), blocks: sizes, indexes: names }), { selector: ({ name }) => name });

describe("the steps of a change of the definitions", () => {
  it("give each store the wanted definitions, and a second start has no step", () => {
    fc.assert(
      fc.property(collections, collections, (old, next) => {
        const have = new Map(old.map(({ name, ...state }) => [name, state]));
        const want = next.map(({ name, validator, blocks, indexes }): CollectionDefinition<{ readonly name: string }> => ({ name, ...(validator && { validator }), ...(blocks && { blocks }), indexes: indexes.map((index) => ({ name: index })) }));
        const states = follow(have, definitionSteps(have, want));
        for (const { name, validator, blocks, indexes } of want) {
          const state = states.get(name);
          expect([...(state?.indexes ?? [])].sort()).toEqual(indexes.map((index) => index.name).sort());
          if (validator !== undefined) expect(state?.validator).toEqual(validator);
          if (blocks !== undefined) expect(state?.blocks).toEqual(blocks);
        }
        for (const [name, state] of have) if (!want.some((one) => one.name === name)) expect(states.get(name)).toEqual(state);
        expect(definitionSteps(states, want)).toEqual([]);
      }),
      { seed: seedOf("datastore: the steps of a change of the definitions"), numRuns: 500 },
    );
  });

  it("start again after a failure at each step", () => {
    const form = formIn(documentCatalog({ ...NESTED }));
    const want = [collectionOf(form, "docs", ["_id"])];
    const steps = definitionSteps(new Map(), want);
    expect(steps.map(({ step }) => step)).toEqual(["make", "make-indexes"]);
    for (let done = 0; done <= steps.length; done += 1) {
      const have = follow(new Map(), steps.slice(0, done));
      expect(definitionSteps(follow(have, definitionSteps(have, want)), want)).toEqual([]);
    }
  });
});

describe("the collection of a container", () => {
  const kinds = (settings: object, more: object = NESTED): { blocks: unknown; validator: boolean; indexes: string[] } => {
    const { blocks, validator, indexes } = collectionOf(formIn(documentCatalog(more, settings)), "docs", []);
    return { blocks, validator: validator !== undefined, indexes: indexes.map(({ kind }) => kind) };
  };

  it("has its keys, its indexes and an index of the end times, and blocks have no such index", () => {
    expect(kinds({})).toEqual({ blocks: undefined, validator: true, indexes: ["key", "value", "text", "end"] });
    expect(kinds({ sizeLimit: { bytes: 10 } })).toEqual({ blocks: { by: "size", bytes: 10 }, validator: true, indexes: ["key", "value", "text"] });
    expect(kinds({ sizeLimit: { bytes: 10, records: 2 } }).blocks).toEqual({ by: "size", bytes: 10, records: 2 });
    const timed = { fields: NESTED.fields };
    expect(kinds({ timeField: "fld-day0000000" }, timed)).toEqual({ blocks: { by: "time" }, validator: false, indexes: [] });
    expect(kinds({ timeField: "fld-day0000000", timeLimit: { seconds: 5, field: "fld-day0000000" } }, timed).blocks).toEqual({ by: "time", seconds: 5 });
  });

  it("gives a changed index a new name with the same record", () => {
    const names = (type?: "string" | "number"): string[] => {
      const fields = [fieldRecord("a", type === undefined ? {} : { type })];
      const indexes = [{ id: "idx-a000000000", container: "ctr-docs000000", name: "a", fields: ["fld-a000000000"], kind: "value" as const }];
      return collectionOf(formIn(documentCatalog({ fields, indexes })), "docs", []).indexes.map(({ name }: IndexDefinition) => name);
    };
    const [first, second] = [names("string"), names("number")];
    expect(first[0]).not.toBe(second[0]);
    expect([first, second].map(([name]) => recordOfIndex(name!))).toEqual(["idx-a000000000", "idx-a000000000"]);
    // An index of one field can have values of each type.
    expect([first[0], second[0]]).not.toContain(names()[0]);
    // The index of the end times has no record.
    expect([recordOfIndex(first[1]!), recordOfIndex("ux:a")]).toEqual([undefined, undefined]);
  });
});
