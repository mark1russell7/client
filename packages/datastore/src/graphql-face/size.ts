/** The size of a GraphQL request, measured before any other work. A request that is too deep or too large reads no row. */

import { Kind, type DocumentNode, type FragmentDefinitionNode, type SelectionSetNode } from "graphql";

/** The size of a part of a request. */
export interface RequestSize {
  /** The number of fields inside each other. The fields of the introspection are not in it, because the validation limits them. */
  readonly depth: number;
  /** The number of fields after each fragment is in its place. */
  readonly fields: number;
}

/** The fields of the introspection. */
const INTROSPECTION: ReadonlySet<string> = new Set(["__schema", "__type"]);

/**
 * This function measures a selection of a request. A fragment that has itself in it has no end, so its size is `Infinity`.
 * It measures each fragment one time, so a chain of fragments that double each other costs no more than its text.
 */
export function sizeOfRequest(document: DocumentNode, selection: SelectionSetNode): RequestSize {
  const fragments = new Map(document.definitions.filter((one): one is FragmentDefinitionNode => one.kind === Kind.FRAGMENT_DEFINITION).map((one) => [one.name.value, one.selectionSet]));
  const known = new Map<string, RequestSize>();
  const sizeOf = (set: SelectionSetNode): RequestSize => {
    let depth = 0;
    let fields = 0;
    for (const one of set.selections) {
      const size = one.kind === Kind.FRAGMENT_SPREAD ? sizeOfFragment(one.name.value) : one.selectionSet === undefined ? { depth: 0, fields: 0 } : sizeOf(one.selectionSet);
      const isField = one.kind === Kind.FIELD;
      depth = Math.max(depth, isField ? 1 + (INTROSPECTION.has(one.name.value) ? 0 : size.depth) : size.depth);
      fields += size.fields + (isField ? 1 : 0);
    }
    return { depth, fields };
  };
  const sizeOfFragment = (name: string): RequestSize => {
    const found = known.get(name);
    if (found !== undefined) return found;
    // A spread of this fragment inside the fragment finds this size.
    known.set(name, { depth: Number.POSITIVE_INFINITY, fields: Number.POSITIVE_INFINITY });
    const set = fragments.get(name);
    const size = set === undefined ? { depth: 0, fields: 0 } : sizeOf(set);
    known.set(name, size);
    return size;
  };
  return sizeOf(selection);
}
