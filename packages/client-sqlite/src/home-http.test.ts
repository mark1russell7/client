/**
 * A chain over HTTP opens a database, uses it and closes it in one call. The HTTP face gives each
 * call a handle scope, so no database stays open after the response.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";
import { createRegistry, handleScopeOf, ProcedureServer, type AnyProcedure, type HandleRef, type ProcedureContext } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { sqliteModule } from "./module.js";

/** The databases that the program used: `probe.see` keeps each one. */
let seen: DatabaseSync[];
let http: Server;

/** The procedure `probe.see` keeps the database of a handle, so the test can examine it after the call. */
const see = {
  path: ["probe", "see"],
  input: z.object({ db: z.object({ handle: z.string() }) }),
  output: z.boolean(),
  metadata: { description: "This procedure tells if a database is open.", effects: { reads: ["handles"], writes: [] } },
  handler: async (input: { db: HandleRef }, ctx: ProcedureContext) => {
    const db = handleScopeOf(ctx).get<DatabaseSync>(input.db);
    seen.push(db);
    return db.isOpen;
  },
} as unknown as AnyProcedure;

beforeEach(async () => {
  seen = [];
  const server = new ProcedureServer({ registry: createRegistry(sqliteModule, { name: "probe", procedures: [see] }) });
  server.registerFromRegistry();
  const handler = procedureHandler(server);
  http = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
});

afterEach(async () => {
  http.closeAllConnections();
  await new Promise<void>((resolve) => http.close(() => resolve()));
});

async function chain(steps: readonly unknown[]): Promise<{ results: unknown[]; final: unknown }> {
  const response = await fetch(`http://127.0.0.1:${(http.address() as AddressInfo).port}/api/client/chain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ steps }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as { results: unknown[]; final: unknown };
}

const db = { $ref: "db" };
const uses = [
  { $proc: ["sqlite", "openDatabase"], input: { path: ":memory:" }, $name: "db" },
  { $proc: ["probe", "see"], input: { db } },
  { $proc: ["sqlite", "userVersion"], input: { db } },
];

describe("a chain over HTTP with a database", () => {
  it("opens, uses and closes the database in one call", async () => {
    const { results } = await chain([...uses, { $proc: ["handle", "close"], input: { handle: { $ref: "db.handle" } } }]);
    expect(results.slice(1)).toEqual([true, 0, { closed: true }]);
    expect(seen.map((database) => database.isOpen)).toEqual([false]);
  });

  it("leaves no database open when the program does not close it", async () => {
    expect((await chain(uses)).final).toBe(0);
    expect(seen.map((database) => database.isOpen)).toEqual([false]);
  });
});
