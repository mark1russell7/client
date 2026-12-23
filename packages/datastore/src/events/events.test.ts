/** The adapter of an event log on the log of `@procedures/eventlog`: its types, its events, its readers and its access rule. */

import { err } from "@mark1russell7/optional";
import { rejects } from "@mark1russell7/rigor-testkit";
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, decodeCatalogEntry, openLog, type EventTypeEntry, type Log } from "@procedures/eventlog";
import { expect, it } from "vitest";
import { fakeLog } from "../../test/fake-log.js";
import { EMPTY, fieldLines, imported, rowsOf } from "../../test/imports.js";
import { recordsIn } from "../catalog/index.js";
import { openDatastore, storedOf, type StoreCondition } from "../contract/index.js";
import { eventAdapter, eventLogDraft } from "./index.js";

/** This function makes a type of events with the properties of its data. */
function entryOf(type: string, properties: object, more: object = {}): EventTypeEntry {
  const entry = decodeCatalogEntry({
    type,
    title: type,
    description: "An event of the test.",
    owner: "test",
    key: ["data.id"],
    versions: [{ version: 1, schema: { type: "object", required: ["id"], properties: { id: { type: "string" }, ...properties } }, started: "2026-01-02" }],
    scope: { rule: "workspace" },
    producers: [{ id: "shop", sources: ["/shop"] }],
    ...more,
  });
  if (entry.tag === "err") throw new Error(JSON.stringify(entry.error));
  return entry.value;
}

const TYPES = [entryOf("order.paid", { amount: { type: "number" }, due: { type: "string", format: "date" } }, { retention: { maxAgeDays: 7 } }), entryOf("order.sent", {}, { retention: { maxAgeDays: 30 } })];
const NOW = Date.parse("2026-03-04T05:06:07.089Z");

/** This function makes a log with three paid orders and one sent order in two workspaces. */
function shopLog(): { log: Log; ids: string[] } {
  const log = openLog({ db: openDatabase(":memory:"), catalog: TYPES, now: () => NOW });
  const events = [
    { type: 0, workspace: "north", id: "1", more: { amount: 5, due: "2026-04-01" } },
    { type: 0, workspace: "south", id: "2", more: { amount: 7 } },
    { type: 1, workspace: "north", id: "1", more: {} },
    { type: 0, workspace: "north", id: "3", more: { amount: 9 } },
  ].map(({ type, workspace, id, more }) => {
    const event = buildEvent(TYPES[type]!, { source: "/shop", schemaversion: 1, time: "2026-03-04T05:00:00.000Z", workspace, subject: `order/${id}`, data: { id, ...more } });
    if (event.tag === "err") throw new Error(JSON.stringify(event.error));
    return event.value;
  });
  expect(log.append(events, { producer: "shop", authtype: "service", authid: "shop" }).map(({ kind }) => kind)).toEqual(["added", "added", "added", "added"]);
  return { log, ids: events.map(({ id }) => id) };
}

const catalog = imported(EMPTY, eventLogDraft({ name: "shop", title: "The events of the shop", types: TYPES }));
const PAID = { from: { table: "order-paid" }, order: [{ column: "order-paid.amount" }], select: [{ column: "order-paid.amount", as: "amount" }, { column: "order-paid.actor", as: "actor" }] };

it("gives the types of the events to the catalog, with the longest time that the log keeps them", () => {
  expect(fieldLines(catalog)).toEqual(["type order.paid", "field order.paid > id string required", "field order.paid > amount number", "field order.paid > due string date", "type order.sent", "field order.sent > id string required"]);
  expect(recordsIn(catalog, "containers")).toMatchObject([{ shape: "event", name: "shop", timeLimit: { seconds: 30 * 86_400 } }]);
  expect(eventLogDraft({ name: "a", title: "A", types: [...TYPES, { type: "note", versions: [], retention: "keep" }] })).not.toHaveProperty("timeLimit");
  expect(eventLogDraft({ name: "a", title: "A", types: [] })).not.toHaveProperty("timeLimit");
});

it("gives the events of the real log with a filter, and refuses an edit with the reason", async () => {
  const { log, ids } = shopLog();
  const store = openDatastore({ catalog, adapter: eventAdapter({ log, readable: "all", pageSize: 2 }) });
  expect(await rowsOf(store, { ...PAID, where: { "order-paid.workspace": "north" } })).toEqual([{ amount: 5, actor: "shop" }, { amount: 9, actor: "shop" }]);
  expect(await rowsOf(store, { from: { table: "shop" }, where: { "shop._id": ids[2] }, select: [{ column: "shop.type", as: "type" }] })).toEqual([{ type: "order.sent" }]);
  const row = (await store.collection("order-paid").get(ids[0]!))!;
  const error = await rejects(() => store.collection("order-paid").set(row.id, { ...row, values: { ...row.values, amount: 1 } }), "an edit of an event");
  expect(error).toMatchObject({ code: "READ_ONLY", message: "The table takes no write. An event of a log does not change. The producer appends a new event." });
});

it("gives the position of each reader", async () => {
  const { log } = shopLog();
  const page = log.read({ topic: { types: ["*"] }, limit: 1, readable: "all" });
  if (page.tag === "err") throw new Error(page.error);
  log.ack("mailer", page.value.next);
  const readers = { from: { table: "shop-readers" }, select: [{ column: "shop-readers.consumer", as: "consumer" }, { column: "shop-readers.lag", as: "lag" }] };
  expect(await rowsOf(openDatastore({ catalog, adapter: eventAdapter({ log, readable: "all" }) }), readers)).toEqual([{ consumer: "mailer", lag: 3 }]);
  const some = openDatastore({ catalog, adapter: eventAdapter({ log, readable: ["north"] }) });
  expect(await rejects(() => some.query({ format: "query/1", ...readers }), "the readers for a caller of one workspace")).toMatchObject({ code: "NO_CAPABILITY", capability: "event-rows" });
  expect(await openDatastore({ catalog, adapter: eventAdapter({ log, readable: "all" }) }).collection("shop-readers").has("mailer")).toBe(true);
});

it("gives a caller only the events of its workspaces, also by an id", async () => {
  const { log, ids } = shopLog();
  const store = openDatastore({ catalog, adapter: eventAdapter({ log, readable: ["south"] }) });
  expect(await rowsOf(store, PAID)).toEqual([{ amount: 7, actor: "shop" }]);
  const orders = store.collection("order-paid");
  expect([await orders.has(ids[0]!), await orders.has(ids[1]!), await store.collection("order-sent").has(ids[1]!), await orders.has("missing")]).toEqual([false, true, false, false]);
  expect([...(await orders.getBatch(ids)).keys()]).toEqual([ids[1]]);
});

it("gives the log only the conditions that it can use, and tells the reason of each other one", async () => {
  const log = fakeLog();
  const adapter = eventAdapter({ log, readable: "all" });
  const condition = (column: string, operator: StoreCondition["operator"], value: unknown): StoreCondition => ({ column, type: "text", operator, value });
  const { id } = recordsIn(catalog, "containers")[0]!;
  await adapter.select!({ collection: storedOf(id), where: [condition("$type", "$in", ["a", "b"]), condition("$workspace", "$eq", "north"), condition("$subject", "$eq", "order/1"), condition("$time", "$gt", "2026")], maxRows: 10 });
  expect(log.requests[0]!.topic).toEqual({ types: ["a", "b"], workspaces: ["north"], subjectPrefix: "order/1" });
  expect(adapter.takes!(storedOf(id), condition("$time", "$gt", "2026"))).toBe("The log reads its events by position, and not by time.");
  expect(adapter.takes!(storedOf(id, "a"), condition("amount", "$eq", 1))).toBe("The log filters by the type, the workspace and the start of the subject only.");
  expect(adapter.takes!(`${id}#readers`, condition("$consumer", "$eq", "x"))).toBe("The log gives each reader.");
  expect(adapter.takes!(storedOf(id), condition("_id", "$eq", "x"))).toBe(true);
});

it("fails when the log refuses the read", async () => {
  const adapter = eventAdapter({ log: { ...fakeLog(), read: () => err("CURSOR_UNKNOWN") }, readable: "all" });
  expect(await rejects(() => adapter.collection("a").getAll(), "a read of a new log")).toMatchObject({ message: "The event log refused the read: CURSOR_UNKNOWN" });
});

it("gives an event with no data and with data that is no record", async () => {
  const log = fakeLog();
  const common = { type: "a", time: "2026-01-01T00:00:00.000Z", source: "/t", workspace: "w" };
  log.events.push({ ...common, id: "1" }, { ...common, id: "2", data: [1] });
  const adapter = eventAdapter({ log, readable: "all" });
  const { id } = recordsIn(catalog, "containers")[0]!;
  const cells = { $time: common.time, $source: "/t", $workspace: "w" };
  expect(await adapter.collection("a").getAll()).toEqual([{ id: "1", values: cells }, { id: "2", values: cells }]);
  expect(await adapter.collection(storedOf(id)).getAll()).toEqual([{ id: "1", values: { ...cells, $type: "a" } }, { id: "2", values: { ...cells, $type: "a", $data: [1] } }]);
});
