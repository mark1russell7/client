/**
 * The check of a draft before its plan. A draft is a list of changes that a person made in a define form. The check uses the
 * catalog only, so a host does it before it opens the store.
 *
 * - The check stops at the first change with a problem, because each later change is for the catalog after it.
 * - A person changes only a container that the person defines and reads as a whole. A plan counts the values of each field.
 * - The words of a problem can name a part that the person does not see. Then the check gives the refusal `part` and no words.
 */

import { applyChanges } from "../catalog/changes.js";
import { schemaAlgebra } from "../catalog/algebra.js";
import type { SchemaChange } from "../catalog/change.js";
import { isLive, type Catalog, type TableRecord } from "../catalog/records.js";
import { COLLECTION_NAMES, recordsIn, type ContainerRecord } from "../catalog/shapes.js";
import { changedRecords, containersById, readChanges } from "../define/changes.js";
import { readablePart, type CatalogReads } from "../define/part.js";
import { holdersOf } from "./holders.js";
import type { MigrationProblem } from "./plan.js";

/** The rights of a person in the definitions of a store. */
export interface DraftReach {
  /** This function tells if the person reads a container, or one of its fields. The container can be a dropped one. */
  readonly reads: CatalogReads;
  /** This function tells if the person changes the definition of a container. With no container, it is the right in the full store. */
  readonly defines: (container?: TableRecord | ContainerRecord) => boolean;
  /** This function gives the part of a catalog that the person sees. The default is `readablePart` with `reads`. */
  readonly partOf?: (catalog: Catalog) => Catalog;
}

/** The options of `checkDraft`. */
export interface DraftOptions {
  /** The rights of the person. With no rights, the person changes each part. */
  readonly reach?: DraftReach | undefined;
  /** A rule of the host on one change, for example a rule on the names. It gives the problem in words, or nothing. */
  readonly rule?: ((before: Catalog, after: Catalog, change: SchemaChange) => string | undefined) | undefined;
}

/**
 * The answer of `checkDraft`.
 *
 * - `refused` with `form`: a value is not a change. The text has its place.
 * - `refused` with `store`: the change needs the right to define in the full store.
 * - `refused` with `part`: the person does not define a changed container, or does not read it as a whole. The host tells no name.
 */
export type DraftCheck =
  | { readonly ok: true; readonly changes: readonly SchemaChange[]; readonly after: Catalog }
  | { readonly ok: false; readonly refused: "form"; readonly problem: string }
  | { readonly ok: false; readonly refused: "store" | "part" }
  | { readonly ok: false; readonly refused?: undefined; readonly problems: readonly MigrationProblem[] };

/** This function tells which right a change does not have, or nothing. */
function missingRight(before: Catalog, after: Catalog, { reads, defines, partOf }: Required<DraftReach>): "store" | "part" | undefined {
  const known = containersById(before);
  const part = partOf(before);
  const seen = new Set([...part.columns, ...recordsIn(part, "fields")].map(({ id }) => id));
  const touched = COLLECTION_NAMES.flatMap((collection) =>
    changedRecords(before, after, collection, { dropped: true }).flatMap((record): readonly (string | undefined)[] => {
      const holders = holdersOf(collection, record);
      // A namespace and a feature are parts of the full store.
      return holders.length === 0 ? [undefined] : holders;
    }),
  );
  const canChange = (holder: TableRecord | ContainerRecord): boolean => {
    const fields = [...before.columns.filter(({ table }) => table === holder.id), ...recordsIn(before, "fields").filter(({ container }) => container === holder.id)];
    // The part of a person has live records only, so a dropped record has the test by itself.
    return defines(holder) && reads(holder) && fields.every((field) => (isLive(field) && isLive(holder) ? seen.has(field.id) : reads(holder, field)));
  };
  for (const id of new Set(touched)) {
    const holder = id === undefined ? undefined : known.get(id);
    if (holder === undefined ? !defines() : !canChange(holder)) return holder === undefined ? "store" : "part";
  }
  return undefined;
}

/**
 * This function checks the changes of a draft in their order. It gives the changes with no stamp, because only the host tells who
 * made a change. `planMigration` makes the plan of them.
 */
export function checkDraft(catalog: Catalog, values: readonly unknown[], { reach, rule }: DraftOptions = {}): DraftCheck {
  const read = readChanges(values, schemaAlgebra(catalog.workspace).isChange!);
  if (!read.ok) return { ok: false, refused: "form", problem: read.problem };
  const rights = reach && { partOf: (one: Catalog) => readablePart(one, reach.reads), ...reach };
  let before = catalog;
  for (const [step, change] of read.changes.entries()) {
    const next = applyChanges(before, [change]);
    if (next.tag === "err") {
      // The same change on the part of the person gives words with no hidden name.
      const seen = rights === undefined ? next : applyChanges(rights.partOf(before), [change]);
      return seen.tag === "err" ? { ok: false, problems: seen.error.map(({ code, message }) => ({ step, code, message })) } : { ok: false, refused: "part" };
    }
    const refused = rights && missingRight(before, next.value, rights);
    if (refused !== undefined) return { ok: false, refused };
    const problem = rule?.(before, next.value, change);
    if (problem !== undefined) return { ok: false, problems: [{ step, code: "BROKEN_RULE", message: problem }] };
    before = next.value;
  }
  return { ok: true, changes: read.changes, after: before };
}
