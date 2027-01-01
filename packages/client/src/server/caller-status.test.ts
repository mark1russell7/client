/**
 * The field `callerStatus` of an error of a handler: a mistake of the caller with a code of the application.
 *
 * - HTTP sends the status of the field, and before it sent 500. Each face gets the code and the message.
 * - The server span has no error status, and the failure goes to no log.
 * - A field that is not a status of the class 4xx changes nothing, and a code of the protocol keeps its status.
 */

import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { procedureHandler } from "../adapters/http/server/handler.js";
import { Client } from "../client/client.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { createProcedure } from "../procedures/define.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { createRegistry } from "../procedures/module.js";
import { callerStatusOf } from "../protocol.js";
import type { ServerErrorPolicy } from "./error-policy.js";
import { pathToMethod } from "./method.js";
import { ProcedureServer } from "./procedure-server.js";

const registry = createRegistry({
  name: "caller-status",
  procedures: [
    createProcedure()
      .path(["orders", "check"])
      .input(z.object({ code: z.string(), callerStatus: z.unknown().optional() }))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async (fields) => {
        throw Object.assign(new Error("the order is not valid"), fields);
      })
      .build(),
  ],
});

const capture = captureTelemetry();
beforeAll(() => void capture.register());
afterEach(() => capture.reset());
afterAll(() => capture.shutdown());

const running: HttpServer[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => new Promise<void>((resolve) => void server.close(() => resolve()))));
});

/** This function starts an HTTP server with an error policy. It gives the URL and the errors of the log. */
async function start(errors?: ServerErrorPolicy): Promise<{ readonly url: string; readonly logged: unknown[] }> {
  const logged: unknown[] = [];
  const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })], onError: (error) => void logged.push(error), ...(errors ? { errors } : {}) });
  server.registerFromRegistry();
  await server.start();
  const http = createServer(procedureHandler(server, { basePath: "/api" }));
  running.push(http);
  await new Promise<void>((resolve) => void http.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`, logged };
}

async function post(url: string, input: unknown): Promise<{ readonly status: number; readonly body: unknown }> {
  const response = await fetch(`${url}/orders/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  return { status: response.status, body: await response.json() };
}

describe("an error with callerStatus", () => {
  it.each([400, 409, 422])("gives the HTTP status %i with the code and the message", async (callerStatus) => {
    const { url, logged } = await start();
    expect(await post(url, { code: "INVALID_ORDER", callerStatus })).toEqual({ status: callerStatus, body: { error: "the order is not valid", code: "INVALID_ORDER", retryable: false } });
    // A mistake of the caller is not a failure of the server
    expect(logged).toEqual([]);
  });

  it("gives a client of HTTP the code of the application", async () => {
    const { url } = await start();
    const client = new Client(new HttpTransport({ baseUrl: url }));
    await expect(client.exec(["orders", "check"], { code: "INVALID_ORDER", callerStatus: 400 })).rejects.toMatchObject({ code: "INVALID_ORDER", message: "the order is not valid" });
  });

  it.each([undefined, 200, 399, 500, 503, 400.5, "400", null])("gives 500 and a line of the log for the value %j", async (callerStatus) => {
    const { url, logged } = await start();
    expect((await post(url, { code: "INVALID_ORDER", callerStatus })).status).toBe(500);
    expect(logged).toHaveLength(1);
  });

  it("does not change the status of a code of the protocol", async () => {
    const { url, logged } = await start();
    expect((await post(url, { code: "FORBIDDEN", callerStatus: 404 })).status).toBe(403);
    expect((await post(url, { code: "INTERNAL_ERROR", callerStatus: 400 })).status).toBe(500);
    expect(logged).toHaveLength(1);
  });

  it("stays hidden under the policy coded, also its status", async () => {
    const { url, logged } = await start({ expose: "coded" });
    expect(await post(url, { code: "INVALID_ORDER", callerStatus: 400 })).toMatchObject({ status: 500, body: { code: "INTERNAL_ERROR", error: "internal error" } });
    expect(logged).toHaveLength(1);
    const open = await start({ expose: "coded", codes: ["INVALID_ORDER"] });
    expect(await post(open.url, { code: "INVALID_ORDER", callerStatus: 400 })).toMatchObject({ status: 400, body: { code: "INVALID_ORDER" } });
  });

  it("can come from the map of the policy", async () => {
    const { url } = await start({ map: () => ({ code: "INVALID_ORDER", message: "not valid", callerStatus: 422 }) });
    expect(await post(url, { code: "ECONNREFUSED" })).toMatchObject({ status: 422, body: { code: "INVALID_ORDER", error: "not valid" } });
  });

  it.each([
    [400, SpanStatusCode.UNSET],
    [undefined, SpanStatusCode.ERROR],
  ])("gives the server span with the value %j the status %i", async (callerStatus, status) => {
    const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
    server.registerFromRegistry();
    await server.start();
    await server.handle({ id: "1", method: pathToMethod(["orders", "check"]), payload: { code: "INVALID_ORDER", callerStatus }, metadata: {} });
    await server.stop();
    const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.SERVER);
    expect(spans).toHaveLength(1);
    expect(spans[0]!.status.code).toBe(status);
    expect(spans[0]!.attributes).toMatchObject({ "error.type": "INVALID_ORDER", "rpc.status_code": "INVALID_ORDER" });
  });
});

describe("callerStatusOf", () => {
  it("reads only an error with a code of the application and the field", () => {
    for (const value of [undefined, null, "a", 1, {}, new Error("a"), { code: "MY_CODE" }, { callerStatus: 400 }]) expect(callerStatusOf(value)).toBeUndefined();
    expect(callerStatusOf({ code: "MY_CODE", callerStatus: 499 })).toBe(499);
  });
});
