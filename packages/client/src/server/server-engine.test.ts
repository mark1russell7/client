/**
 * The engine of the server and `ProcedureServer` on top of it (roadmap O121): the remote events come
 * through the interface `ServerEvents`, and `ProcedureServer` takes the same values as before.
 */

import { fakeClock } from "@mark1russell7/service/testing";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { createEventBus } from "../events/bus.js";
import { EventPublisher } from "../events/publisher.js";
import { createCollectionProcedures } from "../procedures/collection/procedures.js";
import type { CollectionStorage } from "../procedures/collection/storage.js";
import { createProcedure } from "../procedures/define.js";
import { ProcedureRegistry } from "../procedures/registry.js";
import type { ProcedureContext } from "../procedures/types.js";
import { seconds } from "../duration.js";
import { pathToMethod } from "./method.js";
import { ProcedureServer } from "./procedure-server.js";
import { serverLimits, type CallLimit, type ServerLimits } from "./limits.js";
import { ServerEngine, type ServerEvents } from "./server-engine.js";
import type { ServerResponse } from "./types.js";

/** This function starts one subscription and reads its confirmation. */
async function subscribe(server: ServerEngine, topics: string[]): Promise<AsyncIterator<unknown>> {
  const response = (await server.handle({ id: "s", method: { service: "events", operation: "subscribe" }, payload: { topics }, metadata: {} })) as ServerResponse<unknown>;
  expect(response.status).toMatchObject({ type: "success" });
  const items = (response as { stream: AsyncIterable<unknown> }).stream[Symbol.asyncIterator]();
  expect((await items.next()).value).toMatchObject({ type: "subscribed", topics });
  return items;
}

/** A procedure of a test: it takes and gives any value. */
const procedureOf = (path: string[], handler: (ctx: ProcedureContext) => unknown = () => null) =>
  createProcedure()
    .path(path)
    .input(z.unknown())
    .output(z.unknown())
    .handler(async (_input, ctx) => handler(ctx as ProcedureContext))
    .build();

/** A count, as the policies of a limiter take it. */
const count = (value: number): { value: number; unit: string } => ({ value, unit: "count" });

/** One call in each minute, for all the callers together. */
const ONE_CALL: CallLimit = {
  name: "one",
  key: () => "all",
  policy: { type: "sliding-window", limit: count(1), window: seconds(60) },
  store: { kind: "local" },
  evict: { maxKeys: count(10) },
};

describe("ServerEngine", () => {
  it("serves the events of a publisher, gives its bus to the procedures, and ends the subscriptions at the stop", async () => {
    const bus = createEventBus();
    const server = new ServerEngine({ registry: new ProcedureRegistry(), events: new EventPublisher({ bus, topics: ["orders.*"] }) });
    server.registerProcedure(procedureOf(["orders", "create"], (ctx) => ctx.bus!.emit("orders.created", { order: 2 })));
    const items = await subscribe(server, ["orders.created"]);
    server.publish("orders.created", { order: 1 });
    expect((await items.next()).value).toMatchObject({ type: "event", topic: "orders.created", data: { order: 1 }, seq: 1 });
    await server.handle({ id: "p", method: { service: "orders", operation: "create" }, payload: {}, metadata: {} });
    expect((await items.next()).value).toMatchObject({ type: "event", data: { order: 2 }, seq: 2 });
    const end = expect(items.next()).rejects.toMatchObject({ code: "UNAVAILABLE", retryable: true });
    await server.stop();
    await end;
  });

  it("uses only the interface: another object with a bus, a procedure and an end is enough", async () => {
    const end = vi.fn();
    const events: ServerEvents = {
      bus: createEventBus(),
      procedure: procedureOf(["events", "subscribe"]),
      live: { procedures: [procedureOf(["live", "probe"])] },
      end,
    };
    // The expose rule hides the live state, and the pin of events.subscribe is always on
    const server = new ServerEngine({ registry: new ProcedureRegistry(), events, expose: () => false });
    expect(server.publisher).toBe(events);
    expect(server.hasProcedure(["events", "subscribe"])).toBe(true);
    expect(server.hasProcedure(["live", "probe"])).toBe(false);
    await server.stop();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("has no events.subscribe without the option", async () => {
    const server = new ServerEngine({ registry: new ProcedureRegistry() });
    expect(server.publisher).toBeUndefined();
    expect(server.hasProcedure(["events", "subscribe"])).toBe(false);
    await server.stop();
  });

  it("limits the calls with the object of serverLimits, and gives its limiters", async () => {
    const limits = serverLimits([ONE_CALL], { clock: fakeClock() });
    const server = new ServerEngine({ registry: new ProcedureRegistry(), limits });
    server.registerProcedure(procedureOf(["orders", "create"], () => "made"));
    const call = () => server.handle({ id: "c", method: { service: "orders", operation: "create" }, payload: {}, metadata: {} });
    expect(await call()).toMatchObject({ payload: "made" });
    expect(await call()).toMatchObject({ status: { type: "error", code: "RATE_LIMITED", retryable: true } });
    expect(server.limiters().map(({ name }) => name)).toEqual(["one"]);
    await server.stop();
  });

  it("refuses a list of limits, which has no code, and does not serve without its limits", () => {
    const list = [ONE_CALL] as unknown as ServerLimits;
    expect(() => new ServerEngine({ registry: new ProcedureRegistry(), limits: list })).toThrow(/serverLimits\(\)/);
    // An empty list is a list too: the engine does not guess
    expect(() => new ServerEngine({ registry: new ProcedureRegistry(), limits: [] as unknown as ServerLimits })).toThrow(TypeError);
  });

  it("serves the collection procedures that the host makes", async () => {
    const storage = { get: async (id: string) => ({ id, text: "first" }), close: async () => {} } as unknown as CollectionStorage<unknown>;
    const server = new ServerEngine({ registry: new ProcedureRegistry(), collections: { notes: storage } });
    server.registerProcedures(createCollectionProcedures("notes"));
    const answer = await server.handle({ id: "c", method: pathToMethod(["collections", "notes", "get"]), payload: { id: "n1" }, metadata: {} });
    expect(JSON.stringify(answer)).toContain("first");
    await server.stop();
  });
});

describe("ProcedureServer on the engine", () => {
  it("is a ServerEngine, and keeps a publisher that it gets", () => {
    const publisher = new EventPublisher({ topics: ["a"] });
    const server = new ProcedureServer({ registry: new ProcedureRegistry(), events: publisher });
    expect(server).toBeInstanceOf(ServerEngine);
    expect(server.publisher).toBe(publisher);
    expect(new ProcedureServer({ registry: new ProcedureRegistry() }).publisher).toBeUndefined();
  });

  /** The number of checks of a subscription after the clock moves: the publisher checks on its own clock. */
  async function checksAfter(own: boolean, move: "server" | "events"): Promise<number> {
    const clocks = { server: fakeClock(), events: fakeClock() };
    const allow = vi.fn(() => true);
    const server = new ProcedureServer({
      registry: new ProcedureRegistry(),
      clock: clocks.server,
      events: { bus: createEventBus(), topics: ["a"], allow, recheck: { maxAge: seconds(10) }, ...(own ? { clock: clocks.events } : {}) },
    });
    const items = await subscribe(server, ["a"]);
    const before = allow.mock.calls.length;
    await clocks[move].advance(11_000);
    const checks = allow.mock.calls.length - before;
    await items.return?.();
    return checks;
  }

  it("makes a publisher from options on the clock of the server, unless the options give a clock", async () => {
    expect(await checksAfter(false, "server")).toBeGreaterThan(0);
    expect(await checksAfter(true, "server")).toBe(0);
    expect(await checksAfter(true, "events")).toBeGreaterThan(0);
  });
});
