/** The procedures `datastore.graph.*`: the nodes and the edges of a graph container of an open store. */

import type { AnyProcedure, Effects } from "@procedures/client";
import type { ZodType } from "zod";
import type { Edges, GraphData, Nodes } from "../contract/graphs.js";
import { DocumentIndexesOutputSchema, type DocumentIndexesOutput, type DocumentPlace, type OpenStoreRefusal } from "../document/procedure-schemas.js";
import { READ_EFFECTS, type MakeOpenProcedure, type OpenAnswer } from "../document/procedures.js";
import {
  GraphContainerSchema,
  GraphFindInputSchema,
  GraphGetOutputSchema,
  GraphIdInputSchema,
  GraphListInputSchema,
  GraphListOutputSchema,
  GraphSetInputSchema,
  GraphWriteOutputSchema,
  type GraphFindInput,
  type GraphGetOutput,
  type GraphIdInput,
  type GraphListInput,
  type GraphListOutput,
  type GraphPlace,
  type GraphSetInput,
  type GraphWriteOutput,
} from "./procedure-schemas.js";

/** A second write with the same input gives the same graph. A write with an expected version is refused the second time. */
const SET: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: false };
const DELETE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: true, destructive: true };

const PLACE = ["store", "container", "part", "kind"];

/** This function gives the nodes or the edges of a kind. */
const entriesOf = (graph: GraphData, { part, kind }: GraphPlace): Nodes | Edges => (part === "node" ? graph.nodes(kind) : graph.edges(kind));

/** This function makes the procedures `datastore.graph.*` with the function that makes each procedure of an open store. */
export function graphProcedures(make: MakeOpenProcedure): AnyProcedure[] {
  const onGraph = <I extends DocumentPlace, O extends OpenAnswer>(
    name: string,
    schemas: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
    args: string[],
    effects: Effects,
    description: string,
    run: (graph: GraphData, input: I) => Promise<O>,
    count: (answer: Extract<O, { readonly ok: true }>) => number,
  ): AnyProcedure =>
    make(
      ["datastore", "graph", name],
      schemas,
      { description, tags: ["datastore", "graph", name], args, effects },
      ({ store, container }) => ({ store, container, use: effects === READ_EFFECTS ? "read" : "write" }),
      async (store, input) => run(store.graph(input.container), input),
      count,
    );

  return [
    onGraph<GraphIdInput, GraphGetOutput>(
      "get",
      [GraphIdInputSchema, GraphGetOutputSchema],
      [...PLACE, "id"],
      READ_EFFECTS,
      "Give one node or one edge of a graph by its id, with its fields, its version and the two ends of an edge",
      async (graph, input) => ({ ok: true, entry: (await entriesOf(graph, input).get(input.id)) ?? null }),
      ({ entry }) => Number(entry !== null),
    ),
    onGraph<GraphListInput, GraphListOutput>(
      "list",
      [GraphListInputSchema, GraphListOutputSchema],
      PLACE,
      READ_EFFECTS,
      "Give a page of the nodes or the edges of one kind, in the order of their ids",
      async (graph, input) => ({ ok: true, entries: await entriesOf(graph, input).list(input) }),
      ({ entries }) => entries.length,
    ),
    onGraph<GraphFindInput, GraphListOutput>(
      "find",
      [GraphFindInputSchema, GraphListOutputSchema],
      [...PLACE, "index", "values"],
      READ_EFFECTS,
      "Give the nodes or the edges of one kind with the values of an index, in the order of their ids",
      async (graph, input) => ({ ok: true, entries: await entriesOf(graph, input).find(input.index, input.values, input) }),
      ({ entries }) => entries.length,
    ),
    onGraph<GraphSetInput, GraphWriteOutput>(
      "set",
      [GraphSetInputSchema, GraphWriteOutputSchema],
      [...PLACE, "id"],
      SET,
      "Write one node or one edge of a graph. The store refuses a value that breaks a rule of the kind, and an edge between two wrong kinds of nodes",
      async (graph, { part, kind, id, value, from, to, expectedVersion }) => {
        // The schema gives an edge its two ends.
        if (part === "edge") await graph.edges(kind).set(id, { from: from!, to: to!, value }, { expectedVersion });
        else await graph.nodes(kind).set(id, value, { expectedVersion });
        return { ok: true, changed: true };
      },
      () => 1,
    ),
    onGraph<GraphIdInput, GraphWriteOutput>(
      "delete",
      [GraphIdInputSchema, GraphWriteOutputSchema],
      [...PLACE, "id"],
      DELETE,
      "Remove one node or one edge of a graph. The store refuses the delete of a node with an edge",
      async (graph, input) => ({ ok: true, changed: await entriesOf(graph, input).delete(input.id) }),
      ({ changed }) => Number(changed),
    ),
    onGraph<DocumentPlace, DocumentIndexesOutput>(
      "indexes",
      [GraphContainerSchema, DocumentIndexesOutputSchema],
      ["store", "container"],
      READ_EFFECTS,
      "Give the keys and the indexes that the store holds for a graph. It reads no node",
      async (graph) => ({ ok: true, indexes: await graph.indexes() }),
      ({ indexes }) => indexes.length,
    ),
  ];
}
