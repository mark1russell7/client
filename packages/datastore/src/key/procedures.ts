/**
 * The procedures `datastore.key.*`: the operations that only a container of the shape `key` has. They are a time limit for
 * one write, a counter, and a page of keys with their named parts. The procedures `datastore.data.*` get and delete a key.
 */

import type { AnyProcedure, Effects } from "@procedures/client";
import { containerProcedures, READ_EFFECTS, type MakeOpenProcedure } from "../document/procedures.js";
import {
  KeyAddInputSchema,
  KeyAddOutputSchema,
  KeyScanInputSchema,
  KeyScanOutputSchema,
  KeySetInputSchema,
  KeySetOutputSchema,
  type KeyAddInput,
  type KeyAddOutput,
  type KeyScanInput,
  type KeyScanOutput,
  type KeySetInput,
  type KeySetOutput,
} from "./procedure-schemas.js";

/** A write replaces the old value. A second write starts the time limit again. */
const SET: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };
const ADD: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: false };

/** This function makes the procedures `datastore.key.*` with the function that makes each procedure of an open store. */
export function keyProcedures(make: MakeOpenProcedure): AnyProcedure[] {
  const onKeys = containerProcedures(make, "key", (store, container) => store.keySpace(container));
  return [
    onKeys<KeyScanInput, KeyScanOutput>(
      "scan",
      [KeyScanInputSchema, KeyScanOutputSchema],
      ["store", "container", "prefix"],
      READ_EFFECTS,
      "Give a page of the keys with a start, in the order of the keys. Each one has its value, its version and the named parts of the key",
      async (keys, { prefix, after, limit }) => ({ ok: true, entries: await keys.entries({ prefix, after, limit }) }),
      ({ entries }) => entries.length,
    ),
    onKeys<KeySetInput, KeySetOutput>(
      "set",
      [KeySetInputSchema, KeySetOutputSchema],
      ["store", "container", "key", "value"],
      SET,
      "Write the value of a key, with a time limit in seconds when the caller gives one. With expectedVersion, a newer value refuses the write",
      async (keys, { key, value, seconds, expectedVersion }) => {
        await keys.set(key, value, { seconds, expectedVersion });
        return { ok: true };
      },
      () => 1,
    ),
    onKeys<KeyAddInput, KeyAddOutput>(
      "add",
      [KeyAddInputSchema, KeyAddOutputSchema],
      ["store", "container", "key", "by"],
      ADD,
      "Add to the number of a key in one step, and give the sum. Two calls at the same time lose no count",
      async (keys, { key, by, seconds }) => ({ ok: true, sum: await keys.add(key, by, { seconds }) }),
      () => 1,
    ),
  ];
}
