/**
 * The board families as data. A family makes a graph from a seed and its dimensions. The library gives a family as an
 * object with the method `generate`, so a call names it by its name.
 */

import { CELL_FAMILIES, createFamilyRegistry, HIGHWAYS_FAMILIES, type FamilyRegistry, type HighwaysBoard } from "@mark1russell7/highways";
import { refusal } from "./schemas.js";

/** The families of the library, in its order: the families of its screen sets, then the family of the cells. */
const REGISTRY: FamilyRegistry<HighwaysBoard> = createFamilyRegistry([...HIGHWAYS_FAMILIES, ...CELL_FAMILIES]);

const NAMES: ReadonlySet<string> = new Set(REGISTRY.families().map(({ name }) => name));

/** The values of the dimensions of a family. */
export type Dims = NonNullable<Parameters<FamilyRegistry["resolve"]>[1]>;

/** This function gives the record of each family: its fields that are data. */
export const familyRecords = (): object[] =>
  REGISTRY.families().map(({ name, version, owner, meaning, seeding, crossEngine, dimensions }) => ({ name, version, owner, meaning, seeding, crossEngine, dimensions }));

/**
 * This function makes the board of a family, a seed and dimension values. An unknown family, or a dimension value that
 * the family refuses, gives a `VALIDATION_ERROR` with the path of the field.
 */
export function boardOf(family: string, seed: number, dims: Dims): HighwaysBoard {
  if (!NAMES.has(family)) throw refusal("board", "family", "The library has no family with this name. The procedure highways.families gives the names.");
  try {
    REGISTRY.resolve(family, dims);
  } catch (error) {
    throw refusal("board", "dims", (error as Error).message);
  }
  return REGISTRY.generate(family, seed, dims);
}
