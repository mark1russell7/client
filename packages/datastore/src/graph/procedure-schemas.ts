/** The schemas of the procedures `datastore.graph.*`. */

import * as z from "zod";
import { name } from "../catalog/schema.js";
import type { DocumentValue } from "../contract/documents.js";
import type { EdgeEnd } from "../contract/graphs.js";
import { PAGE_LIMIT } from "../contract/key-space.js";
import { RefusedSchema, type DocumentPlace, type OpenStoreRefusal } from "../document/procedure-schemas.js";

/** The place of the nodes or the edges of one kind. The container has the shape `graph`. */
export interface GraphPlace extends DocumentPlace {
  /** The part of the graph: its nodes or its edges. */
  readonly part: "node" | "edge";
  /** The id or the name of a kind of the part. */
  readonly kind: string;
}

/** The input of `datastore.graph.get` and `datastore.graph.delete`. */
export interface GraphIdInput extends GraphPlace {
  readonly id: string;
}

/** The input of `datastore.graph.list`. */
export interface GraphListInput extends GraphPlace {
  /** The start of each id. */
  readonly prefix?: string | undefined;
  /** The page starts after this id. */
  readonly after?: string | undefined;
  readonly limit?: number | undefined;
}

/** The input of `datastore.graph.find`. */
export interface GraphFindInput extends Omit<GraphListInput, "prefix"> {
  /** The id or the name of an index of the kind. */
  readonly index: string;
  /** One value for each field of the index, in the order of the fields. */
  readonly values: readonly unknown[];
}

/** The input of `datastore.graph.set`. An edge has `from` and `to`, and a node has none of them. */
export interface GraphSetInput extends GraphIdInput {
  /** The fields by their stored names. */
  readonly value: DocumentValue;
  readonly from?: EdgeEnd | undefined;
  readonly to?: EdgeEnd | undefined;
  /** The version of the current node or edge, or `null` for none. */
  readonly expectedVersion?: string | null | undefined;
}

/** One node or one edge of an answer. An edge has its two ends, with the ids of their kinds. */
export interface GraphEntry {
  readonly id: string;
  readonly value: DocumentValue;
  readonly version: string;
  readonly from?: EdgeEnd;
  readonly to?: EdgeEnd;
}

/** The output of `datastore.graph.get`. The entry is `null` when no node or edge has the id. */
export type GraphGetOutput = { readonly ok: true; readonly entry: GraphEntry | null } | OpenStoreRefusal;

/** The output of `datastore.graph.list` and `datastore.graph.find`. */
export type GraphListOutput = { readonly ok: true; readonly entries: readonly GraphEntry[] } | OpenStoreRefusal;

/** The output of `datastore.graph.set` and `datastore.graph.delete`. */
export type GraphWriteOutput = { readonly ok: true; /** The answer is `false` when a delete found no node or edge. */ readonly changed: boolean } | OpenStoreRefusal;

const CONTAINER = {
  store: name("The id of a store of the host"),
  container: name("The id or the name of a container of the shape graph"),
};
const PLACE = {
  ...CONTAINER,
  part: z.enum(["node", "edge"]).describe("The part of the graph: node for its nodes, edge for its edges"),
  kind: name("The id or the name of a kind of nodes or edges"),
};
const ID = z.string().min(1).describe("The id of the node or the edge. It is in its kind one time");
const PAGE = {
  after: z.string().optional().describe("The page starts after this id"),
  limit: z.number().int().min(1).max(PAGE_LIMIT).optional().describe(`The most nodes or edges of the answer. The default is ${PAGE_LIMIT}`),
};
const END = z.strictObject({ kind: name("The id or the name of a kind of nodes"), id: z.string().min(1).describe("The id of the node") });
const VALUE = z.record(z.string(), z.unknown());

/** The input schema of `datastore.graph.indexes`. */
export const GraphContainerSchema: z.ZodType<DocumentPlace> = z.strictObject(CONTAINER);

/** The input schema of `datastore.graph.get` and `datastore.graph.delete`. */
export const GraphIdInputSchema: z.ZodType<GraphIdInput> = z.strictObject({ ...PLACE, id: ID });

/** The input schema of `datastore.graph.list`. */
export const GraphListInputSchema: z.ZodType<GraphListInput> = z.strictObject({ ...PLACE, prefix: z.string().optional().describe("The start of each id of the answer"), ...PAGE });

/** The input schema of `datastore.graph.find`. */
export const GraphFindInputSchema: z.ZodType<GraphFindInput> = z.strictObject({
  ...PLACE,
  index: name("The id or the name of an index of the kind"),
  values: z.array(z.unknown()).describe("One value for each field of the index, in the order of the fields"),
  ...PAGE,
});

/** The input schema of `datastore.graph.set`. */
export const GraphSetInputSchema: z.ZodType<GraphSetInput> = z
  .strictObject({
    ...PLACE,
    id: ID,
    value: VALUE.describe("The fields by their stored names"),
    from: END.optional().describe("The node where the edge starts. A node has no such part"),
    to: END.optional().describe("The node where the edge ends. A node has no such part"),
    expectedVersion: z.string().nullable().optional().describe("The version of the current node or edge, or null for none. The store refuses the write when a different version is there"),
  })
  .refine(({ part, from, to }) => (part === "edge") === (from !== undefined) && (part === "edge") === (to !== undefined), "An edge has from and to, and a node has none of them");

const EntrySchema = z.object({
  id: z.string().describe("The id of the node or the edge"),
  value: VALUE.describe("The fields by their stored names"),
  version: z.string().describe("The version. The same value has the same version"),
  from: END.optional().describe("The node where the edge starts, with the id of its kind"),
  to: END.optional().describe("The node where the edge ends, with the id of its kind"),
});

/** The output schema of `datastore.graph.get`. */
export const GraphGetOutputSchema: z.ZodType<GraphGetOutput> = z.union([
  z.object({ ok: z.literal(true), entry: EntrySchema.nullable().describe("The node or the edge, or null when it is not there") }),
  RefusedSchema,
]) as unknown as z.ZodType<GraphGetOutput>;

/** The output schema of `datastore.graph.list` and `datastore.graph.find`. */
export const GraphListOutputSchema: z.ZodType<GraphListOutput> = z.union([
  z.object({ ok: z.literal(true), entries: z.array(EntrySchema).describe("The nodes or the edges, in the order of their ids") }),
  RefusedSchema,
]) as unknown as z.ZodType<GraphListOutput>;

/** The output schema of `datastore.graph.set` and `datastore.graph.delete`. */
export const GraphWriteOutputSchema: z.ZodType<GraphWriteOutput> = z.union([
  z.object({ ok: z.literal(true), changed: z.boolean().describe("false when a delete found no node or edge") }),
  RefusedSchema,
]) as unknown as z.ZodType<GraphWriteOutput>;
