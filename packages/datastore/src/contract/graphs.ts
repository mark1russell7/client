/**
 * The nodes and the edges of a container of the shape `graph`. A store gives the interface `StoreGraph`. The core holds
 * the kinds, the fields, the rules and the relations of the container, and the store gets them as a `GraphForm`.
 */

import { recordsIn } from "../catalog/shapes.js";
import { isLive, type Catalog } from "../catalog/records.js";
import { documentProblems, isKeyValue } from "../document/check.js";
import type { DocumentPart } from "../document/form.js";
import type { GraphForm, GraphKind } from "../graph/form.js";
import type { DocumentEntry, DocumentValue, StoreIndex } from "./documents.js";
import { pageOf, type ContainerHost, type PageOptions } from "./key-space.js";
import { DatastoreRefusal, type RowProblem } from "./refusal.js";

/** The node at one end of an edge. */
export interface EdgeEnd {
  /** The id or the name of a kind of nodes. An answer of the datastore has the id. */
  readonly kind: string;
  /** The id of the node. */
  readonly id: string;
}

/** One node of a kind. The version is of its value, so the same value has the same version. */
export type NodeEntry = DocumentEntry;

/** One edge of a kind. */
export interface EdgeEntry extends DocumentEntry {
  readonly from: EdgeEnd;
  readonly to: EdgeEnd;
}

/** The options of a write of a node or an edge. */
export interface GraphWriteOptions {
  /** The version of the current node or edge, or `null` for none. The write then needs the capability `graph-swap`. */
  readonly expectedVersion?: string | null | undefined;
}

/** What a caller writes for an edge. */
export interface EdgeInput {
  readonly from: EdgeEnd;
  readonly to: EdgeEnd;
  /** The fields of the edge by their stored names. The default is no field. */
  readonly value?: DocumentValue | undefined;
}

/** The ends of an edge in a store: the relation that permits them, and the ids of the nodes. */
export interface StoreEnds {
  /** The id of the relation: a pair of the form of the kind. */
  readonly relation: string;
  readonly from: string;
  readonly to: string;
}

/** One node or one edge of a store. An edge has its ends. */
export interface StoreGraphEntry extends DocumentEntry {
  readonly ends?: StoreEnds;
}

/** The nodes and the edges of one container in a store. A kind has its id. The core checks each call before the store gets it. */
export interface StoreGraph {
  /** This method gives a node or an edge, or nothing. */
  get(kind: string, id: string): Promise<StoreGraphEntry | undefined>;
  /**
   * This method writes a node or an edge.
   *
   * @throws VersionConflictError when the current one does not have the expected version. DatastoreRefusal when an end is
   *   not there, or when a different one has the values of a key or the only place at an end. Then nothing changes.
   */
  set(kind: string, id: string, entry: Pick<StoreGraphEntry, "value" | "ends">, options: GraphWriteOptions): Promise<void>;
  /**
   * This method removes a node or an edge, and tells if it was there.
   *
   * @throws DatastoreRefusal when an edge has the node at an end
   */
  delete(kind: string, id: string): Promise<boolean>;
  /** This method gives a page of a kind, in the order of the code points of the ids. A store with the capability `graph-list` has it. */
  list?(kind: string, page: PageOptions & { readonly limit: number }): Promise<readonly StoreGraphEntry[]>;
  /** This method gives a page of a kind with the values of an index, in the order of the ids. A store with the capability `graph-index` has it. */
  find?(kind: string, index: string, values: readonly unknown[], page: Omit<PageOptions, "prefix"> & { readonly limit: number }): Promise<readonly StoreGraphEntry[]>;
  /** This method gives the keys and the indexes that the store holds. A store with the capability `graph-index` has it. */
  indexes?(): Promise<readonly StoreIndex[]>;
}

/** The parts that the nodes and the edges of a kind share. */
interface GraphEntries<E> {
  /** This method gives a node or an edge with its version, or nothing. */
  get(id: string): Promise<E | undefined>;
  /** This method removes a node or an edge, and tells if it was there. A node with an edge stays, and the call is refused. */
  delete(id: string): Promise<boolean>;
  /** This method gives a page of the kind in the order of the ids. */
  list(page?: PageOptions): Promise<readonly E[]>;
  /** This method gives a page with the values of an index. The index has its id or its name, and the values have the order of its fields. */
  find(index: string, values: readonly unknown[], page?: Omit<PageOptions, "prefix">): Promise<readonly E[]>;
}

/** The nodes of one kind, as a caller of the datastore uses them. */
export interface Nodes extends GraphEntries<NodeEntry> {
  /**
   * This method writes a node. The keys of the value are the stored names of the fields.
   *
   * @throws DatastoreRefusal when the node breaks a rule of its kind, and VersionConflictError when it has a newer version
   */
  set(id: string, value: DocumentValue, options?: GraphWriteOptions): Promise<void>;
}

/** The edges of one kind, as a caller of the datastore uses them. */
export interface Edges extends GraphEntries<EdgeEntry> {
  /**
   * This method writes an edge between two nodes.
   *
   * @throws DatastoreRefusal when no relation permits the two kinds of nodes, or when a node is not there. The refusal is also
   *   for an edge that breaks a rule of its kind. VersionConflictError when the edge has a newer version
   */
  set(id: string, edge: EdgeInput, options?: GraphWriteOptions): Promise<void>;
}

/** One graph, as a caller of the datastore uses it. */
export interface GraphData {
  /** This method gives the nodes of a kind, by its id or its name. */
  nodes(kind: string): Nodes;
  /** This method gives the edges of a kind, by its id or its name. */
  edges(kind: string): Edges;
  /** This method gives the keys and the indexes that the store holds for the graph. */
  indexes(): Promise<readonly StoreIndex[]>;
}

/** What the nodes and the edges of a container get from the open datastore. */
export interface GraphHost extends ContainerHost<StoreGraph> {
  /** This function gives the current form of the container. */
  readonly form: () => GraphForm;
  readonly catalog: () => Catalog;
}

/** This function gives the problems of a value of a kind. A problem with no field names the kind. */
export const entryProblems = (container: string, { id: kind, form }: GraphKind, row: string, value: unknown): RowProblem[] => documentProblems(form, value).map((problem) => ({ capability: "values", table: container, row, column: kind, ...problem }));

/** The words of an edge that no relation of its kind permits. */
export const NO_PAIR = "no relation of the kind of edges joins the two kinds of nodes";

/** This function makes the nodes and the edges of one container with the checks of the core. */
export function graphOf({ record, form, catalog, source, need, read, write }: GraphHost): GraphData {
  /** This function gives the id of a live record of the container by its id or its name. */
  const idIn = (collection: "fields" | "indexes", name: string, permits: (id: string) => boolean): string | undefined => {
    const live = (recordsIn(catalog(), collection) as readonly { readonly id: string; readonly name: string; readonly container: string; readonly dropped?: true }[]).filter((one) => isLive(one) && one.container === record().id && permits(one.id));
    return (live.find(({ id }) => id === name) ?? live.find((one) => one.name === name))?.id;
  };
  const kindNamed = (name: string, kind: "node" | "edge"): GraphKind | undefined => {
    const { kinds } = form();
    const id = idIn("fields", name, (one) => kinds.some((own) => own.id === one && own.kind === kind));
    return kinds.find((own) => own.id === id);
  };
  const liveKind = (name: string, kind: "node" | "edge"): GraphKind => {
    const found = kindNamed(name, kind);
    if (found === undefined) throw new DatastoreRefusal("NO_TABLE", `The graph has no live kind of ${kind}s with the name ${name}`);
    return found;
  };
  const refuse = (problems: readonly RowProblem[]): void => {
    if (problems.length > 0) throw new DatastoreRefusal("BAD_ROWS", `A record of a graph breaks a rule of the catalog: ${[...new Set(problems.map(({ problem }) => problem))].join(". ")}`, { problems });
  };

  /** This function makes the methods that nodes and edges share. */
  const entriesOf = <E>(name: string, kind: "node" | "edge", entryOf: (entry: StoreGraphEntry, kind: GraphKind) => E): { readonly current: () => GraphKind; readonly entries: GraphEntries<E> } => {
    const { id: own } = liveKind(name, kind);
    const current = (): GraphKind => liveKind(own, kind);
    const all = (found: readonly StoreGraphEntry[], now: GraphKind): E[] => found.map((one) => entryOf(one, now));
    return {
      current,
      entries: {
        get: async (id) => {
          const now = current();
          const found = await read("get", () => source.get(own, id));
          return found && entryOf(found, now);
        },
        delete: (id) =>
          write("delete", () => {
            current();
            return () => source.delete(own, id);
          }),
        list: async (page = {}) => {
          const now = current();
          need("graph-list");
          const limited = pageOf(page);
          return all(await read("list", () => source.list!(own, limited)), now);
        },
        find: async (index, values, page = {}) => {
          const now = current();
          need("graph-index");
          const id = idIn("indexes", index, (one) => now.form.indexes.some((part) => part.id === one));
          const part: DocumentPart | undefined = now.form.indexes.find((one) => one.id === id);
          if (part === undefined) throw new DatastoreRefusal("NO_TABLE", `The kind of ${kind}s has no live index with the name ${index}`);
          if (values.length !== part.fields.length || !values.every((value, n) => isKeyValue(value, part.fields[n]!))) refuse([{ capability: "values", table: record().id, row: "", column: own, problem: "the values are not one value for each field of the index, of the type of the field" }]);
          const limited = pageOf(page);
          return all(await read("find", () => source.find!(own, part.id, values, limited)), now);
        },
      },
    };
  };

  /** This function checks a value and gives the write for the store. */
  const save = (current: () => GraphKind, id: string, value: DocumentValue, { expectedVersion }: GraphWriteOptions, endsFor?: (kind: GraphKind, container: string) => StoreEnds): Promise<void> =>
    write("set", () => {
      const [kind, container] = [current(), record().id];
      if (id === "") refuse([{ capability: "values", table: container, row: id, column: kind.id, problem: "the id is empty" }]);
      refuse(entryProblems(container, kind, id, value));
      const ends = endsFor?.(kind, container);
      if (expectedVersion !== undefined) need("graph-swap");
      return () => source.set(kind.id, id, { value, ...(ends === undefined ? {} : { ends }) }, expectedVersion === undefined ? {} : { expectedVersion });
    });

  return {
    nodes: (name) => {
      const { current, entries } = entriesOf(name, "node", ({ id, value, version }): NodeEntry => ({ id, value, version }));
      return { ...entries, set: (id, value, options = {}) => save(current, id, value, options) };
    },
    edges: (name) => {
      const { current, entries } = entriesOf(name, "edge", ({ id, value, version, ends }, { pairs }): EdgeEntry => {
        const pair = pairs.find((one) => one.id === ends!.relation)!;
        return { id, from: { kind: pair.from, id: ends!.from }, to: { kind: pair.to, id: ends!.to }, value, version };
      });
      return {
        ...entries,
        set: (id, { from, to, value = {} }, options = {}) =>
          save(current, id, value, options, (kind, container) => {
            const [start, end] = [from, to].map((one) => kindNamed(one.kind, "node")?.id);
            const pair = kind.pairs.find((one) => one.from === start && one.to === end);
            if (pair === undefined) refuse([{ capability: "keys", table: container, row: id, column: kind.id, problem: NO_PAIR }]);
            return { relation: pair!.id, from: from.id, to: to.id };
          }),
      };
    },
    indexes: async () => {
      record();
      need("graph-index");
      return read("indexes", () => source.indexes!());
    },
  };
}
