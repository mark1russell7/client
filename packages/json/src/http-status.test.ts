/**
 * The status of a mistake of the caller over HTTP: 400, and 409 when a `test` operation of a patch fails.
 *
 * Before, each code of `JsonError` was unknown to the server, so the caller got 500 and the server logged a fault.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ProcedureServer, createRegistry } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jsonModule } from "./module.js";

let http: Server;
let base = "";
const logged: unknown[] = [];

beforeAll(async () => {
  const registry = createRegistry(jsonModule);
  const server = new ProcedureServer({ registry, onError: (error) => void logged.push(error) });
  server.registerFromRegistry();
  await server.start();
  http = createServer(procedureHandler(server, { basePath: "/api" }));
  await new Promise<void>((resolve) => void http.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
});
afterAll(() => new Promise<void>((resolve) => void http.close(() => resolve())));

/** This function calls a procedure over HTTP. It gives the status and the text of the reply. */
async function post(path: string, input: unknown): Promise<{ readonly status: number; readonly text: string }> {
  const reply = await fetch(`${base}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  return { status: reply.status, text: await reply.text() };
}

describe("the HTTP status of a mistake of the caller", () => {
  it.each([
    ["json/query", { value: {}, pointer: "no-slash" }, 400, "INVALID_POINTER"],
    ["json/query", { value: {}, path: "a[" }, 400, "INVALID_POINTER"],
    ["json/merge", { target: {}, patch: JSON.parse('{"__proto__":{"a":1}}') as unknown }, 400, "PROTOTYPE_KEY"],
    ["json/patch", { value: {}, patch: [{ op: "remove", path: "/a" }] }, 400, "INVALID_PATCH"],
    ["json/patch", { value: { a: 1 }, patch: [{ op: "test", path: "/a", value: 2 }] }, 409, "TEST_FAILED"],
    ["yaml/parse", { text: "a: [" }, 400, "INVALID_YAML"],
    ["csv/parse", { text: '"a' }, 400, "INVALID_CSV"],
  ])("%s with %j gives %i %s", async (path, input, status, code) => {
    const reply = await post(path, input);
    expect(reply.text).toContain(code);
    expect(reply.status).toBe(status);
    expect(logged).toEqual([]);
  });

  it("is 200 for a call with no mistake", async () => {
    expect((await post("json/query", { value: { a: 1 }, pointer: "/a" })).status).toBe(200);
  });
});
