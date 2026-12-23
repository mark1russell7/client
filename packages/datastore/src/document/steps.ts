/**
 * The definitions of the collections of a store as data, and the steps to the definitions of a catalog. The steps start
 * from the state of the store. Thus a second start after a failure does only the steps that are not done.
 */

import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import type { DocumentForm, DocumentPath } from "./form.js";
import { validatorOf, type JsonSchema } from "./validator.js";

/** The kinds of an index in a store of documents. An index of the kind `end` removes each document at its end time. */
export const DOCUMENT_INDEX_KINDS = ["key", "value", "text", "end"] as const;

/** One index of a collection. */
export interface IndexDefinition {
  /** The name in the store. It has a hash of the definition, so a changed index has a new name. */
  readonly name: string;
  readonly kind: (typeof DOCUMENT_INDEX_KINDS)[number];
  /** The fields of the index, with their stored names. An index of the kind `end` has none. */
  readonly fields: readonly DocumentPath[];
}

/** How a collection keeps its documents in blocks. It does not change after the first step. */
export type BlockDefinition = { readonly by: "size"; readonly bytes: number; readonly records?: number } | { readonly by: "time"; /** The time after which a document goes. */ readonly seconds?: number };

/** One collection that a store holds. */
export interface CollectionDefinition<I extends { readonly name: string } = IndexDefinition> {
  readonly name: string;
  /** Without it, the steps do not touch the validator. */
  readonly validator?: JsonSchema;
  readonly blocks?: BlockDefinition;
  readonly indexes: readonly I[];
}

/** The state of a collection in a store: the names of the indexes that the adapter owns, and the definitions. */
export interface CollectionState {
  readonly validator?: JsonSchema | undefined;
  readonly blocks?: BlockDefinition | undefined;
  readonly indexes: readonly string[];
}

/** One step of a change of the definitions. */
export type DefinitionStep<I extends { readonly name: string } = IndexDefinition> =
  | { readonly step: "make"; readonly collection: string; readonly validator?: JsonSchema; readonly blocks?: BlockDefinition }
  | { readonly step: "validate"; readonly collection: string; readonly validator: JsonSchema }
  | { readonly step: "resize"; readonly collection: string; readonly blocks: BlockDefinition }
  | { readonly step: "drop-index"; readonly collection: string; readonly name: string }
  | { readonly step: "make-indexes"; readonly collection: string; readonly indexes: readonly I[] };

/** The start of the name of each index that the document family owns. */
export const DOCUMENT_INDEX_PREFIX = "dx:";

/** This function gives the id of the record of an index from its name, or nothing. The index of the end times has no record. */
export const recordOfIndex = (name: string): string | undefined => /^dx:(?:key|value|text):([^:]+):/.exec(name)?.[1];

const indexOf = (kind: IndexDefinition["kind"], id: string, fields: readonly DocumentPath[]): IndexDefinition => ({
  name: `${DOCUMENT_INDEX_PREFIX}${kind}:${id}:${canonicalHash(fields.map(({ path, type }) => [path, type ?? null])).slice(0, 8)}`,
  kind,
  fields,
});

/** This function gives the definition of the blocks of a container, or nothing. */
function blocksOf({ sizeLimit, timeField, timeLimit }: DocumentForm): BlockDefinition | undefined {
  if (sizeLimit !== undefined) return { by: "size", bytes: sizeLimit.bytes, ...(sizeLimit.records === undefined ? {} : { records: sizeLimit.records }) };
  if (timeField !== undefined) return { by: "time", ...(timeLimit === undefined ? {} : { seconds: timeLimit.seconds }) };
  return undefined;
}

/**
 * This function gives the collection of a container.
 *
 * @param name The name of the collection in the store
 * @param own The names of the fields that the store adds to each document
 */
export function collectionOf(form: DocumentForm, name: string, own: readonly string[]): CollectionDefinition {
  const blocks = blocksOf(form);
  return {
    name,
    // A collection in the order of the time has blocks of many documents, and no store checks one document of a block.
    ...(blocks?.by === "time" ? {} : { validator: validatorOf(form, own) }),
    ...(blocks === undefined ? {} : { blocks }),
    indexes: [
      ...form.keys.map(({ id, fields }) => indexOf("key", id, fields)),
      ...form.indexes.map(({ id, kind, fields }) => indexOf(kind, id, fields)),
      // Blocks have their own end. In each other collection, a write can give a document its end time.
      ...(blocks === undefined ? [indexOf("end", "time", [])] : []),
    ],
  };
}

/** This function tells if a store has a wanted definition. */
const same = (have: unknown, want: object): boolean => canonicalJson(have ?? null) === canonicalJson(want);

/** This function gives the steps from the state of a store to the wanted collections, in their order. A collection that no definition names stays as it is. */
export function definitionSteps<I extends { readonly name: string }>(have: ReadonlyMap<string, CollectionState>, want: readonly CollectionDefinition<I>[]): DefinitionStep<I>[] {
  return want.flatMap(({ name: collection, validator, blocks, indexes }): DefinitionStep<I>[] => {
    const state = have.get(collection);
    const names = new Set(state?.indexes);
    const wanted = new Set(indexes.map(({ name }) => name));
    const missing = indexes.filter(({ name }) => !names.has(name));
    // A collection with no definition of its own needs no first step: the first index or the first write makes it.
    const first: DefinitionStep<I>[] = state === undefined && (validator !== undefined || blocks !== undefined) ? [{ step: "make", collection, ...(validator === undefined ? {} : { validator }), ...(blocks === undefined ? {} : { blocks }) }] : [];
    return [
      ...first,
      ...(state !== undefined && validator !== undefined && !same(state.validator, validator) ? [{ step: "validate", collection, validator } as const] : []),
      ...(state !== undefined && blocks !== undefined && !same(state.blocks, blocks) ? [{ step: "resize", collection, blocks } as const] : []),
      ...[...names].filter((name) => !wanted.has(name)).map((name) => ({ step: "drop-index", collection, name }) as const),
      ...(missing.length === 0 ? [] : [{ step: "make-indexes", collection, indexes: missing } as const]),
    ];
  });
}
