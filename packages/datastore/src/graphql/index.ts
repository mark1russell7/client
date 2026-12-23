/**
 * The entry `@procedures/datastore/graphql`: a GraphQL service as a store. The object types with an id are the tables, the
 * queries are the reads, the mutations are the writes and the subscriptions are the feed.
 *
 * The definitions are those of the service, so the datastore changes none of them. The host gives the transport, with its
 * own access and its own retries. `readGraphqlSchema` reads the schema, and `graphqlDraft` gives it to `importChanges`.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import { StorageListeners } from "@procedures/collections";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreCondition } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { placeOf, storedOf } from "../contract/container-tables.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { line, sourceAdapter, sourceCapabilities } from "../source/adapter.js";
import { feedFailed } from "../telemetry.js";
import { GraphqlError, requestOf, resultOf, type GraphqlCall, type GraphqlSubscribe } from "./call.js";
import { filterOf, graphqlModel, inputValue, type ListQuery, type TypeModel, type TypeOperations } from "./model.js";
import type { GraphqlField, GraphqlSchema } from "./schema.js";
import { deleteMutation, isDone, put, resultSelection, saveMutation } from "./writes.js";

export { graphqlAnswer, GraphqlError, graphqlPost, type GraphqlAnswer, type GraphqlCall, type GraphqlPost, type GraphqlProblem, type GraphqlRequest, type GraphqlSubscribe } from "./call.js";
export { graphqlDraft } from "./definitions.js";
export type { TypeOperations } from "./model.js";
export { graphqlSchemaOf, INTROSPECTION_QUERY, readGraphqlSchema, type GraphqlField, type GraphqlInput, type GraphqlKind, type GraphqlRef, type GraphqlSchema, type GraphqlType } from "./schema.js";

/** The options of `graphqlAdapter`. */
export interface GraphqlAdapterOptions {
  readonly schema: GraphqlSchema;
  readonly call: GraphqlCall;
  /** The start of a subscription. Without it, the store has no feed. */
  readonly subscribe?: GraphqlSubscribe | undefined;
  /** The id of the container of the service in the catalog. The feed gives its changes for the tables of this container. */
  readonly container?: string | undefined;
  /** The type of each table of the catalog that is not a table of the container, by the stored name of the table. */
  readonly types?: Readonly<Record<string, string>> | undefined;
  /** The names of the operations of a type, by the name of the type. The adapter finds each other operation by its name. */
  readonly operations?: Readonly<Record<string, TypeOperations>> | undefined;
  /** The most objects of one page. The default is 100. */
  readonly pageSize?: number | undefined;
}

const NO_DEFINITIONS = "The definitions are those of the service, and the datastore only reads them.";

/**
 * This function gives the capability list of a service.
 *
 * @param lacks - The reason why the service takes no write, and the reason why it gives no feed.
 */
export function graphqlCapabilities({ write, feed }: { readonly write?: string | undefined; readonly feed?: string | undefined } = {}): CapabilityList {
  return sourceCapabilities(NO_DEFINITIONS, {
    "type-rows": line("store", "Each object type with an id is a table, and a query of the service gives its objects."),
    "one-record": write === undefined ? line("store", "One mutation saves or deletes one object.") : line("none", write),
    "one-container": line("none", "A service has one mutation for each object, and no commit of many mutations."),
    "commit": line("none", "A service has no commit of many mutations."),
    "version": line("none", "A service has no common form of a version of an object."),
    "values": write === undefined ? line("core", "The core checks each cell before the mutation. The service checks it again.") : line("none", write),
    "unique": line("none", "The service holds its own keys, and it does not tell them."),
    "keys": line("none", "The service holds its own links, and it does not tell its delete rules."),
    "feed": feed === undefined ? line("store", "The subscriptions of the service tell each change.") : line("none", feed),
  });
}

/** The capability list of a service with the mutations and the subscriptions of each type. */
export const GRAPHQL_CAPABILITIES: CapabilityList = /* @__PURE__ */ graphqlCapabilities();

/** The most own writes that wait for their change in the feed. */
const OWN_WRITES = 1000;

/** The code of the error of a service that does not find an object. */
const NOT_FOUND = "NOT_FOUND";

/** This function gives the reason why a service has no feed, or nothing. A feed that misses a kind of change is no feed. */
function feedLack({ subscribe, container, types = {} }: GraphqlAdapterOptions, models: ReadonlyMap<string, TypeModel>): string | undefined {
  if (subscribe === undefined) return "The adapter has no transport for a subscription.";
  const named = Object.values(types);
  if (container === undefined && named.length === 0) return "The feed needs the id of the container of the service.";
  const missing = [...models.values()].filter(({ type, isFeedFull }) => !isFeedFull && (container !== undefined || named.includes(type.name))).map(({ type }) => type.name);
  return missing.length === 0 ? undefined : `The service has no subscription for each new, changed and deleted object of ${missing.join(", ")}.`;
}

/** This function gives the objects of one page, and the cursor of the next page. The last page has no cursor. */
function pageOf({ field, form }: ListQuery, result: unknown): { readonly items: readonly unknown[]; readonly cursor?: string | undefined } {
  const holder = isRecord(result) ? result : {};
  const list = (form === "rows" ? result : holder[form]) ?? [];
  if (!Array.isArray(list)) throw new TypeError(`The query ${field.name} gave no list`);
  const items = form === "edges" ? list.map((edge) => (isRecord(edge) ? edge["node"] : undefined)) : list;
  const info = holder["pageInfo"];
  return { items: items.filter((item) => item !== null && item !== undefined), cursor: isRecord(info) && info["hasNextPage"] === true ? String(info["endCursor"]) : undefined };
}

/** This function makes the row of an object. An empty field has no cell, and a link has the id of its object. */
function rowOf({ columns }: TypeModel, item: unknown): DatastoreRow {
  const { id, ...fields } = item as Readonly<Record<string, unknown>>;
  const cells = columns.flatMap(({ name, isLink }) => {
    const value = fields[name] ?? null;
    return value === null ? [] : [[name, isLink ? String((value as { readonly id: unknown }).id) : value]];
  });
  return { id: String(id), values: Object.fromEntries(cells) };
}

/** This function gives the key of a change, so an own write finds its change in the feed. An empty cell is no cell. */
const changeKey = ({ type }: TypeModel, id: string, values?: DatastoreRow["values"]): string =>
  canonicalJson([type.name, id, values === undefined ? null : Object.fromEntries(Object.entries(values).filter(([, value]) => (value ?? null) !== null))]);

/** This function makes the adapter of a GraphQL service. */
export function graphqlAdapter(options: GraphqlAdapterOptions): StoreAdapter {
  const { schema, call, subscribe, container, types = {}, pageSize = 100 } = options;
  const models = graphqlModel(schema, options.operations);
  const canWrite = [...models.values()].some(({ save, create, update, delete: remove }) => (save ?? create ?? update ?? remove) !== undefined);
  const capabilities = graphqlCapabilities({ write: canWrite ? undefined : "The service has no mutation for its types.", feed: feedLack(options, models) });
  const listeners = new StorageListeners<readonly StoreChange[]>();
  /** The origin of each own write that waits for its change, by the key of the change. */
  const origins = new Map<string, string>();
  let ends: (() => void)[] = [];

  const noRows = (why: string): DatastoreRefusal => new DatastoreRefusal("NO_CAPABILITY", why, { capability: "type-rows" });
  const modelOf = (stored: string): TypeModel => {
    const name = types[stored] ?? placeOf(stored)?.type ?? stored;
    const model = models.get(name);
    if (model === undefined) throw noRows(`The service has no type ${name} with an id`);
    return model;
  };
  const run = async (kind: "query" | "mutation", field: GraphqlField, values: Readonly<Record<string, unknown>>, selection: string): Promise<unknown> => resultOf(await call(requestOf(kind, field, values, selection)));

  async function* pages(stored: string, where: readonly StoreCondition[]): AsyncGenerator<readonly DatastoreRow[]> {
    const model = modelOf(stored);
    const { list, selection } = model;
    if (typeof list === "string") throw noRows(list);
    const values: Record<string, unknown> = {};
    for (const condition of where) {
      const filter = filterOf(schema, model, condition);
      if (typeof filter !== "string") put(values, filter.path, filter.value);
    }
    const { field, form, limit, next } = list;
    if (limit !== undefined) values[limit.name] = pageSize;
    const inner = form === "rows" ? selection : form === "nodes" ? `nodes { ${selection} }` : `edges { node { ${selection} } }`;
    const document = next?.by === "cursor" ? `${inner} pageInfo { hasNextPage endCursor }` : inner;
    const seen = new Set<unknown>();
    for (let count = 0; ; ) {
      const { items, cursor } = pageOf(list, await run("query", field, { ...values }, document));
      const rows = items.map((item) => rowOf(model, item));
      yield rows;
      const mark = next?.by === "cursor" ? cursor : next?.by === "count" ? rows[0]?.id : undefined;
      if (mark === undefined) return;
      // A service that ignores the cursor or the count gives the same page again, and the read has no end.
      if (seen.has(mark)) throw new Error(`The query ${field.name} gave the same page two times`);
      seen.add(mark);
      count += rows.length;
      values[next!.input.name] = next!.by === "cursor" ? mark : count;
    }
  }

  const get = async (stored: string, id: string): Promise<DatastoreRow | undefined> => {
    const model = modelOf(stored);
    if (model.get === undefined) {
      for await (const rows of pages(stored, [{ column: "_id", type: "text", operator: "$eq", value: id }])) {
        const found = rows.find((row) => row.id === id);
        if (found !== undefined) return found;
      }
      return undefined;
    }
    const own = inputValue(schema, model.get.args.find(({ name }) => name === "id")!.type, id, true);
    if (own === undefined) return undefined;
    try {
      const item = await run("query", model.get, { id: own }, model.selection);
      return item === null ? undefined : rowOf(model, item);
    } catch (error) {
      if (error instanceof GraphqlError && error.code === NOT_FOUND) return undefined;
      throw error;
    }
  };

  /** This function sends one change of the service to the listeners, for each table of the type. */
  const tell = (model: TypeModel, id: string, row?: DatastoreRow): void => {
    const key = changeKey(model, id, row?.values);
    const origin = origins.get(key);
    origins.delete(key);
    const tag = origin === undefined ? {} : { origin };
    const { name } = model.type;
    const collections = [...Object.keys(types).filter((stored) => types[stored] === name), ...(container === undefined ? [] : [storedOf(container, name)])];
    listeners.emit(collections.map((collection) => (row === undefined ? { type: "delete", collection, id, ...tag } : { type: "set", collection, id, value: row, ...tag })));
  };

  /** This function starts the subscriptions of a type. An error is a log record, because no caller waits for it. */
  const start = (model: TypeModel): (() => void)[] => {
    const open = (field: GraphqlField, selection: string, use: (result: unknown) => void): (() => void) =>
      subscribe!(requestOf("subscription", field, {}, selection), {
        next: (answer) => {
          try {
            const result = resultOf(answer);
            if (result !== null) use(result);
          } catch (error) {
            feedFailed("graphql", error);
          }
        },
        error: (error) => feedFailed("graphql", error),
      });
    return [
      ...model.changed.map((field) =>
        open(field, model.selection, (item) => {
          const row = rowOf(model, item);
          tell(model, row.id, row);
        }),
      ),
      ...model.deleted.map((field) => open(field, field.type.kind === "SCALAR" ? "" : "id", (item) => tell(model, String(isRecord(item) ? item["id"] : item)))),
    ];
  };
  const stop = (): void => {
    for (const end of ends) end();
    ends = [];
    origins.clear();
  };

  /** This function sends a mutation. The change that the feed then gives has the origin of the write. */
  const send = async ({ field, values }: ReturnType<typeof saveMutation>, key: string, origin: string | undefined): Promise<boolean> => {
    if (origin !== undefined && ends.length > 0) {
      if (origins.size >= OWN_WRITES) origins.delete(origins.keys().next().value!);
      origins.set(key, origin);
    }
    try {
      return isDone(await run("mutation", field, values, resultSelection(schema, field)));
    } catch (error) {
      origins.delete(key);
      throw error;
    }
  };

  return sourceAdapter({
    system: "graphql",
    capabilities,
    source: {
      pages,
      get,
      hasGet: (stored) => modelOf(stored).get !== undefined,
      takes: (stored, condition) => {
        const filter = filterOf(schema, modelOf(stored), condition);
        return typeof filter === "string" ? filter : true;
      },
    },
    write: async (batch, { origin } = {}) => {
      const [write, ...more] = batch;
      if (write === undefined) return [];
      if (more.length > 0) throw new DatastoreRefusal("NO_CAPABILITY", capabilities["one-container"].how, { capability: "one-container" });
      if (write.type === "clear") throw new DatastoreRefusal("READ_ONLY", "The service has no mutation that deletes each object of a type");
      const model = modelOf(write.collection);
      const old = await get(write.collection, write.id);
      if (write.type === "delete") return [old !== undefined && (await send(deleteMutation(schema, model, write.id), changeKey(model, write.id), origin))];
      const mutation = saveMutation(schema, model, write.row, old);
      if (!(await send(mutation, changeKey(model, write.id, write.row.values), origin))) throw new GraphqlError([{ message: `The mutation ${mutation.field.name} did not save the object` }]);
      return [true];
    },
    ...(capabilities.feed.level === "store" && {
      observe: (listener: (changes: readonly StoreChange[]) => void) => {
        const end = listeners.add(listener);
        if (ends.length === 0) ends = [...models.values()].flatMap(start);
        return () => {
          end();
          if (listeners.size === 0) stop();
        };
      },
    }),
    close: async () => {
      listeners.clear();
      stop();
    },
  });
}
