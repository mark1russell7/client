/**
 * The documents of a list of a request. The documents are one `document-query/1`, and each list in them is one more for all
 * the documents. Thus the count of the queries follows the request, and not the count of the documents.
 */

import { MAX_QUERY_ROWS } from "@mark1russell7/coeval/query";
import type { QueryResult } from "@mark1russell7/coeval/query";
import { isRecord } from "@mark1russell7/optional/read";
import type { FieldNode, GraphQLInputObjectType, GraphQLResolveInfo } from "graphql";
import { DOCUMENT_CELLS, DOCUMENT_QUERY_FORMAT, type DocumentListStep } from "../document/query.js";
import type { CollectionFields, CollectionList, FaceCollection } from "./collections.js";
import { checkedLimit, chunksOf, filterOf, rowsOf, selectedFields, type ListArguments, type Run } from "./run.js";

type Row = Readonly<Record<string, unknown>>;

/** One document or one item of a list that a query found. */
interface Found {
  /** The id of the document. */
  readonly id: string;
  /** The id and the places of the item, and the same of the item that holds it. */
  readonly key: string;
  readonly parent: string;
  readonly node: unknown;
  /** The items of each selected list. The node has the same arrays. */
  readonly lists: readonly unknown[][];
}

/** The documents or the items that a query reads: the steps over the lists on the way, and the fields of the type. */
interface Source {
  readonly steps: readonly DocumentListStep[];
  /** A list of single values has no fields. */
  readonly fields: CollectionFields | undefined;
  readonly nodes: readonly FieldNode[];
}

/** This function reads the documents of a collection with the selected fields. */
export async function readDocuments(run: Run, info: GraphQLResolveInfo, collection: FaceCollection, args: ListArguments, filter: GraphQLInputObjectType | undefined): Promise<readonly unknown[]> {
  const documents = run.store.collections!.documents(collection.record.id);
  const ask = (query: Row): Promise<QueryResult> => documents.query(query);

  const read = async ({ steps, fields, nodes }: Source, parts: Row): Promise<readonly Found[]> => {
    const at = steps.at(-1)?.as ?? "t";
    const cells: string[] = [];
    const lists: { readonly field: CollectionList; readonly nodes: readonly FieldNode[] }[] = [];
    type Make = (row: Row, items: readonly unknown[][]) => unknown;
    const cell = (path: string): Make => {
      const known = cells.indexOf(path);
      const name = `c${known < 0 ? cells.push(path) - 1 : known}`;
      return (row) => row[name];
    };
    /** This function gives the maker of an object from a row. It also finds the cells and the lists that the object needs. */
    const objectOf = (level: CollectionFields, own: readonly FieldNode[]): Make => {
      const makers = [...selectedFields(info, own)].flatMap(([name, same]): [string, Make][] => {
        const field = level.get(same[0]!.name.value);
        if (field === undefined) return [];
        if (field.kind === "id") return [[name, (row) => row["id"]]];
        if (field.kind === "cell") return [[name, cell(field.path)]];
        if (field.kind === "object") return [[name, objectOf(field.fields, same)]];
        const index = lists.push({ field, nodes: same }) - 1;
        return [[name, (_row, items) => items[index]]];
      });
      return (row, items) => Object.fromEntries(makers.map(([name, make]) => [name, make(row, items)]));
    };
    const make = fields === undefined ? cell(DOCUMENT_CELLS.value) : objectOf(fields, nodes);
    const rows = await rowsOf(run, ask, {
      format: DOCUMENT_QUERY_FORMAT,
      as: "t",
      ...(steps.length > 0 && { lists: steps }),
      ...parts,
      select: [
        { column: `t.${DOCUMENT_CELLS.id}`, as: "id" },
        ...steps.map(({ as }, index) => ({ column: `${as}.${DOCUMENT_CELLS.place}`, as: `p${index}` })),
        ...cells.map((path, index) => ({ column: `${at}.${path}`, as: `c${index}` })),
      ],
    });
    const found = rows.map((row): Found => {
      const id = row["id"] as string;
      const places = [id, ...steps.map((_step, index) => row[`p${index}`])];
      const items = lists.map((): unknown[] => []);
      return { id, key: JSON.stringify(places), parent: JSON.stringify(places.slice(0, -1)), node: make(row, items), lists: items };
    });
    const byKey = new Map(found.map((one) => [one.key, one]));
    const ids = [...new Set(found.map(({ id }) => id))];
    for (const [index, { field, nodes: own }] of lists.entries()) {
      const as = `i${steps.length}`;
      const inner = { steps: [...steps, { path: `${at}.${field.path}`, as }], fields: field.fields, nodes: own };
      for (const some of chunksOf(ids)) {
        const items = await read(inner, { where: { [`t.${DOCUMENT_CELLS.id}`]: { $in: some } }, order: [{ column: `${as}.${DOCUMENT_CELLS.place}` }], limit: run.left + 1 });
        // A write between the two queries can add an item that has no parent in the first one.
        for (const { parent, node } of items) byKey.get(parent)?.lists[index]!.push(node);
      }
    }
    return found;
  };

  const { where, order } = args;
  const found = await read(
    { steps: [], fields: collection.fields, nodes: info.fieldNodes },
    {
      ...(isRecord(where) && { where: filterOf(filter!, where) }),
      order: [...(order ?? []).map(({ column, direction }) => ({ column: `t.${column}`, direction: direction ?? "asc" })), { column: `t.${DOCUMENT_CELLS.id}` }],
      limit: Math.min(run.left + 1, checkedLimit(args) ?? MAX_QUERY_ROWS),
    },
  );
  return found.map(({ node }) => node);
}
