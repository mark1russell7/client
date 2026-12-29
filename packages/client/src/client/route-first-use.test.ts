/**
 * The first `route()` or `routeStream()` of a client loads the code of the routes. These tests start
 * routes before that load ends, and they make the load fail one time.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import type { Client as ClientClass } from "./client.js";
import type { Message, ResponseItem, Transport } from "./types.js";

/** The error of a load of the code. */
const NO_CHUNK = "the chunk is not on the server";

/** A transport that answers each call with the path of the call. */
const echo = {
  name: "echo",
  async *send(message: Message) {
    yield { id: message.id, status: { type: "success", code: 200 }, payload: `${message.method.service}.${message.method.operation}`, metadata: {} } as unknown as ResponseItem<unknown>;
  },
  close: async () => {},
} as unknown as Transport;

describe("the first route of a client loads the code of the routes", () => {
  let client: ClientClass;
  let loads: number;
  let failures: number;

  beforeEach(async () => {
    vi.resetModules();
    loads = 0;
    failures = 0;
    vi.doMock("./routes.js", async (original) => {
      loads++;
      if (failures-- > 0) throw new Error(NO_CHUNK);
      return original();
    });
    const [{ Client }, { ProcedureRegistry }, { createProcedure }] = await Promise.all([import("./client.js"), import("../procedures/registry.js"), import("../procedures/define.js")]);
    const registry = new ProcedureRegistry();
    for (const name of ["notes", "users"]) {
      registry.register(createProcedure().path([name, "get"]).input(z.object({ id: z.number() })).output(z.string()).handler(async ({ id }) => `${name} ${String(id)}`).build());
    }
    client = new Client(echo).useRegistry(registry);
  });

  afterEach(() => {
    vi.doUnmock("./routes.js");
    vi.resetModules();
  });

  const ROUTE = { notes: { get: { id: 1 } }, users: { get: { id: 2 } } };

  it("does not load it for a call", async () => {
    await client.call({ service: "notes", operation: "get" }, { id: 1 });
    expect(loads).toBe(0);
  });

  it("answers two routes that start before the load ends", async () => {
    const [first, second] = await Promise.all([client.route({ route: ROUTE }), client.route({ route: { notes: { get: { id: 3 } } } })]);
    expect(first).toMatchObject({ notes: { get: { success: true, data: "notes 1" } }, users: { get: { success: true, data: "users 2" } } });
    expect(second).toMatchObject({ notes: { get: { success: true, data: "notes 3" } } });
    expect(loads).toBe(1);
  });

  it("gives each result and the end of a stream that starts the load", async () => {
    const { results, complete } = client.routeStream({ route: ROUTE });
    const answers: unknown[] = [];
    for await (const { path, result } of results) answers.push([path.join("."), result.success ? result.data : result.error]);
    expect(answers.sort()).toEqual([["notes.get", "notes 1"], ["users.get", "users 2"]]);
    await expect(complete).resolves.toMatchObject({ notes: { get: { data: "notes 1" } }, users: { get: { data: "users 2" } } });
    expect(loads).toBe(1);
  });

  it("gives the error of a failed load to the caller of the route", async () => {
    failures = 1;
    await expect(client.route({ route: ROUTE })).rejects.toThrow();
    expect(loads).toBe(1);
  });

  it("throws for a route key that is not valid, before and after the load", async () => {
    const hostile = () => client.routeStream({ route: JSON.parse('{"__proto__": {"x": {}}}') });
    expect(hostile).toThrow(/Invalid route key/);
    await client.route({ route: ROUTE });
    expect(hostile).toThrow(/Invalid route key/);
  });

  it("resolves a route in the registry of its start, not in a registry that the client gets during the load", async () => {
    const answer = client.route({ route: ROUTE });
    client.useRegistry(new (await import("../procedures/registry.js")).ProcedureRegistry());
    expect(await answer).toMatchObject({ notes: { get: { data: "notes 1" } } });
    expect(await client.route({ route: ROUTE })).toMatchObject({ notes: { get: { success: false, error: { code: "NOT_FOUND" } } } });
  });

  it("tries a failed load again at the next route", async () => {
    failures = 1;
    await expect(client.route({ route: ROUTE })).rejects.toThrow();
    // The runner of the tests keeps a failed module, and a browser does not: the mock starts again
    vi.doUnmock("./routes.js");
    expect(await client.route({ route: ROUTE })).toMatchObject({ notes: { get: { data: "notes 1" } } });
  });

  it("gives the error of a failed load to both ends of a stream", async () => {
    failures = 1;
    const { results, complete } = client.routeStream({ route: ROUTE });
    await expect(results[Symbol.asyncIterator]().next()).rejects.toThrow();
    await expect(complete).rejects.toThrow();
  });
});
