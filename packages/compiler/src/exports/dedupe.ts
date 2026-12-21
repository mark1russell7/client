/**
 * The merge of equal definitions of an exports manifest. A generic type gives one definition for
 * each use, for example `Err<E>` gives `Err_E`, `Err_E_2` to `Err_E_9` with the same schema. Each
 * tool schema carries the definitions that it reaches, so each copy costs tokens of context.
 */

import type { ExportsJsonSchema } from "./types.js";

const PREFIX = "#/$defs/";
/** The text that stands for a reference of a definition to itself, so two equal recursive types merge. */
const SELF = "#self";

/** The definitions after the merge, and the name of the definition that stands for each merged name. */
export interface MergedDefinitions {
  readonly defs: ReadonlyMap<string, ExportsJsonSchema>;
  /** Each merged name and the name that replaced it. A name that was not merged is absent. */
  readonly merged: ReadonlyMap<string, string>;
}

/**
 * This function merges the definitions with an equal schema. Two definitions are equal when their
 * schemas are equal after each reference points to its merged name. The merge repeats until no
 * two definitions are equal, so a definition that refers to two copies merges too. The first name
 * by code unit stays. A definition that refers to itself is equal to another one with the same
 * shape. A cycle of two or more definitions merges only when its members were merged before.
 */
export function mergeEqualDefinitions(defs: ReadonlyMap<string, ExportsJsonSchema>): MergedDefinitions {
  const names = [...defs.keys()].sort(compare);
  const standsFor = new Map<string, string>();
  const resolve = (name: string): string => {
    let current = name;
    for (let next = standsFor.get(current); next !== undefined; next = standsFor.get(current)) current = next;
    return current;
  };
  for (let changed = true; changed; ) {
    changed = false;
    const seen = new Map<string, string>();
    for (const name of names) {
      if (standsFor.has(name)) continue;
      const key = JSON.stringify(rewritten(defs.get(name), resolve, name));
      const first = seen.get(key);
      if (first === undefined) {
        seen.set(key, name);
      } else {
        standsFor.set(name, first);
        changed = true;
      }
    }
  }
  const kept = new Map<string, ExportsJsonSchema>();
  for (const name of names) {
    if (!standsFor.has(name)) kept.set(name, rewritten(defs.get(name), resolve) as ExportsJsonSchema);
  }
  return { defs: kept, merged: new Map([...standsFor.keys()].map((name) => [name, resolve(name)])) };
}

/**
 * This function gives the value with each `$ref` of a definition rewritten to the name that stands
 * for it. With `own`, a reference to the definition itself becomes `SELF`.
 */
export function rewritten(value: unknown, resolve: (name: string) => string, own?: string): unknown {
  if (Array.isArray(value)) return value.map((item) => rewritten(item, resolve, own));
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, member] of Object.entries(value)) {
    if (key === "$ref" && typeof member === "string" && member.startsWith(PREFIX)) {
      const name = resolve(member.slice(PREFIX.length));
      out[key] = own !== undefined && name === resolve(own) ? `${PREFIX}${SELF}` : `${PREFIX}${name}`;
    } else {
      out[key] = rewritten(member, resolve, own);
    }
  }
  return out;
}

/** A comparison of two names by code unit, the same on each platform. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
