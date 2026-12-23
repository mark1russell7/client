/** The parts that the checks of a catalog share. These are a record with its path, the groups of a list, and the test of a repeated name. */

import type { Path } from "@mark1russell7/optional/read";
import { isLive, type CatalogRecord } from "./records.js";

/** A record with its path in the catalog. */
export interface Placed<T extends CatalogRecord> {
  readonly record: T;
  readonly path: Path;
}

/** A problem before the check adds its rule and its pointer. */
export interface Found {
  /** The id of the record with the problem. */
  readonly record: string;
  readonly path: Path;
  readonly message: string;
}

/** One use of a name: the record that has the name, the path of the name, and the name. */
export interface NameUse {
  readonly record: string;
  readonly path: Path;
  readonly name: string;
}

/** This function gives each record of a collection with its path. */
export function place<T extends CatalogRecord>(collection: string, records: readonly T[]): Placed<T>[] {
  return records.map((record, index) => ({ record, path: [collection, index] }));
}

/** This function gives the live records of a list. */
export function liveOf<T extends CatalogRecord>(placed: readonly Placed<T>[]): Placed<T>[] {
  return placed.filter(({ record }) => isLive(record));
}

/** This function gives the live records of a list by their ids. */
export function liveMap<T extends CatalogRecord>(placed: readonly Placed<T>[]): Map<string, T> {
  return new Map(liveOf(placed).map(({ record }) => [record.id, record]));
}

/** This function puts the items of a list into groups by a key. An item with no key is in no group. */
export function groupsOf<T>(items: readonly T[], keyOf: (item: T) => string | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}

/** This function gives the form of a name for a comparison in which a capital letter makes no difference. */
export const folded = (name: string): string => name.toLowerCase();

/** This function gives a problem for each name that a name before it has. */
export function* repeated(uses: readonly NameUse[], message: (name: string) => string, same: (name: string) => string = folded): Generator<Found> {
  for (const [, ...more] of groupsOf(uses, (use) => same(use.name)).values()) {
    for (const { record, path, name } of more) yield { record, path, message: message(name) };
  }
}
