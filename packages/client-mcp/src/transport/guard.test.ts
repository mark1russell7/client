/**
 * The checks of a request to the Streamable HTTP face (CLI-35): the browser checks in one
 * function, the one admission of the credentials by the server (CLI-2b), the body limit, the
 * initialize rule, the session limit (256 by default since CLI-51), and the cancel of the tasks of
 * a session that closes.
 */

import { describe, it, expect, vi } from "vitest";
import { metrics, type MeterProvider } from "@opentelemetry/api";
import { request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server as SdkServer } from "@modelcontextprotocol/sdk/server/index.js";
import type { Transport as SdkTransport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { CallToolResultSchema, CreateTaskResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { ProcedureServer, createProcedure, createRegistry, defineModule, type AnyProcedure } from "@procedures/client";
import { createMcpHost } from "../host.js";
import { MCP_HTTP_LIMITS, assertLoopbackBind, guardMcpRequest } from "./guard.js";
import { createHttpTransport } from "./http.js";
import { log } from "../log.js";
import { cleanupAfterEach, serve, until } from "../../test/support.js";

const cleanups = cleanupAfterEach();

/**
 * This function serves a handler on a listener of the test, on a free port of loopback, and gives
 * the URL of the endpoint. The endpoint has no listener of its own (CLI-11).
 */
async function listenFor(handle: (req: IncomingMessage, res: ServerResponse) => boolean): Promise<string> {
  return (await serve(handle, cleanups)).href;
}

/** A request on a loopback socket with these headers. */
function request(headers: Record<string, string>, method = "POST") {
  return { method, headers, socket: { localAddress: "127.0.0.1" } } as never;
}

const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } },
};

const POST_HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };

describe("guardMcpRequest", () => {
  it("passes a local request", () => {
    expect(guardMcpRequest(request({ host: "127.0.0.1:3003", authorization: "Bearer secret-token-0123" }))).toEqual({ ok: true });
    expect(guardMcpRequest(request({ host: "localhost:3003" }))).toEqual({ ok: true });
  });

  it("checks no token: a token option fails one time with the migration, and each later request stays refused (CLI-2b)", () => {
    const withToken = { token: "secret-token-0123" } as never;
    // The first call throws, with a message that names the migration
    expect(() => guardMcpRequest(request({ host: "127.0.0.1", authorization: "Bearer secret-token-0123" }), withToken)).toThrow(TypeError);
    // Each later call gives a refusal without an error: no error for each request, and no request passes
    for (const authorization of ["Bearer secret-token-0123", "Bearer wrong", undefined]) {
      const refused = guardMcpRequest(request({ host: "127.0.0.1", ...(authorization !== undefined ? { authorization } : {}) }), withToken);
      expect(refused).toMatchObject({ ok: false, status: 500, code: "INTERNAL_ERROR" });
      expect(refused.ok === false && refused.message).toMatch(/hostPolicy\(\{ token \}\).*server\.admission\(credentials\)/);
    }
    // Without the token option, the browser checks pass as before
    expect(guardMcpRequest(request({ host: "127.0.0.1" }))).toEqual({ ok: true });
  });

  it("refuses DNS rebinding and a web page of another origin", () => {
    expect(guardMcpRequest(request({ host: "attacker.example" }))).toMatchObject({ ok: false, status: 403, code: "FORBIDDEN", reason: "host-header-not-allowed" });
    expect(guardMcpRequest(request({ host: "box.local" }), { allowedHosts: ["box.local"] })).toEqual({ ok: true });
    expect(guardMcpRequest(request({ host: "127.0.0.1", origin: "https://evil.example" }))).toMatchObject({ ok: false, status: 403, code: "FORBIDDEN", reason: "origin-not-allowed" });
    expect(guardMcpRequest(request({ host: "127.0.0.1", origin: "https://app.example" }), { allowedOrigins: ["https://app.example"] })).toEqual({ ok: true });
    // A request with a cookie needs a named origin: "*" does not permit it (CSRF)
    expect(guardMcpRequest(request({ host: "127.0.0.1", origin: "https://app.example", cookie: "s=1" }), { allowedOrigins: "*", ambient: true })).toMatchObject({ ok: false, status: 403 });
  });

  it("refuses a listener that is not loopback, unless it is allowed", () => {
    expect(() => assertLoopbackBind("127.0.0.1")).not.toThrow();
    expect(() => assertLoopbackBind("localhost")).not.toThrow();
    expect(() => assertLoopbackBind("0.0.0.0")).toThrow(/not a loopback address/);
    expect(() => assertLoopbackBind("0.0.0.0", true)).not.toThrow();
  });
});

describe("the sessions of the Streamable HTTP endpoint", () => {
  /**
   * An endpoint on its own port with an SDK server for each session. With a token, a procedure
   * server with that token admits each request (CLI-2b): the endpoint has no token check of its own.
   */
  async function endpoint(options: { maxSessions?: number; maxBodyBytes?: number; allowedOrigins?: string[]; token?: string } = {}, busy?: () => ReadonlySet<string>) {
    const servers: SdkServer[] = [];
    const { token, ...limits } = options;
    const procedures = token !== undefined ? new ProcedureServer({ registry: createRegistry(), token }) : undefined;
    const http = createHttpTransport(
      { ...limits },
      async (transport) => {
        const server = new SdkServer({ name: "guard", version: "0" }, { capabilities: {} });
        servers.push(server);
        await server.connect(transport as unknown as SdkTransport);
      },
      {
        ...(busy ? { busySessions: busy } : {}),
        ...(procedures ? { admission: (credentials: Parameters<ProcedureServer["admission"]>[0]) => procedures.admission(credentials) } : {}),
      }
    );
    cleanups.push(() => http.close());
    let requests = 0;
    const url = await listenFor((req, res) => {
      requests++;
      return http.handle(req, res);
    });
    return { http, url, servers, requests: () => requests };
  }

  /** This function starts a session with a bare initialize request. */
  async function initialize(url: string, headers: Record<string, string> = POST_HEADERS): Promise<Response> {
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(INITIALIZE) });
    await response.text();
    return response;
  }

  /** This function sends a ping in a session. */
  async function ping(url: string, session: string): Promise<Response> {
    const response = await fetch(url, {
      method: "POST",
      headers: { ...POST_HEADERS, "mcp-session-id": session, "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }),
    });
    await response.text();
    return response;
  }

  it("starts a session only for initialize, so a stray POST makes no server", async () => {
    const { http, url, servers } = await endpoint();
    const stray = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    expect(stray.status).toBe(400);
    const bad = await fetch(url, { method: "POST", headers: POST_HEADERS, body: "{" });
    expect(bad.status).toBe(400);
    expect(servers).toHaveLength(0);
    expect((await initialize(url)).status).toBe(200);
    expect(servers).toHaveLength(1);
    expect(http.sessions).toBe(1);
  });

  it("closes the server of an initialize that the SDK refuses", async () => {
    const { http, url, servers } = await endpoint();
    // Without text/event-stream in Accept, the SDK answers 406 and makes no session
    const refused = await initialize(url, { "content-type": "application/json", accept: "application/json" });
    expect(refused.status).toBe(406);
    expect(http.sessions).toBe(0);
    expect(servers).toHaveLength(1);
    await until(() => servers[0]!.transport === undefined);
  });

  it("refuses a body above the limit, at the start of a session and in a session", async () => {
    const { url, servers } = await endpoint({ maxBodyBytes: 400 });
    const big = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify({ ...INITIALIZE, pad: "x".repeat(500) }) });
    expect(big.status).toBe(413);
    expect(servers).toHaveLength(0);
    const id = (await initialize(url)).headers.get("mcp-session-id")!;
    const later = await fetch(url, {
      method: "POST",
      headers: { ...POST_HEADERS, "mcp-session-id": id, "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping", params: { pad: "x".repeat(500) } }),
    });
    expect(later.status).toBe(413);
    // The refusal in a session has the code of the refusal at the start of a session (CLI-85)
    expect(((await later.json()) as { error: { data: { code: string } } }).error.data.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("answers 401 with the scheme for a request without the token: the admission of the server refuses it (CLI-2b)", async () => {
    const { url, servers } = await endpoint({ token: "secret-token-0123" });
    const refused = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify(INITIALIZE) });
    expect(refused.status).toBe(401);
    expect(refused.headers.get("www-authenticate")).toBe('Bearer realm="mcp"');
    expect(await refused.json()).toMatchObject({ error: { data: { code: "UNAUTHORIZED" } } });
    expect(servers).toHaveLength(0);
    // The scheme is case-insensitive (CLI-60)
    expect((await initialize(url, { ...POST_HEADERS, authorization: "bearer secret-token-0123" })).status).toBe(200);
  });

  it("reads the bearer scheme in any case, with one or more spaces (RFC 7235, CLI-60)", async () => {
    const { url } = await endpoint({ token: "secret-token-0123" });
    for (const authorization of ["Bearer secret-token-0123", "bearer secret-token-0123", "BEARER secret-token-0123", "bearer   secret-token-0123", "BEARER secret-token-0123 "]) {
      expect((await initialize(url, { ...POST_HEADERS, authorization })).status, authorization).toBe(200);
    }
  });

  it("refuses a request without the token or with a wrong one, and names the scheme", async () => {
    const { url, servers } = await endpoint({ token: "secret-token-0123" });
    for (const authorization of [
      undefined,
      "",
      "Bearer",
      "Bearer ",
      "Bearer wrong",
      "Bearer secret-token-01234",
      "Bearer secret-token-0123 x",
      "Bearer\tsecret-token-0123",
      "Basic secret-token-0123",
    ]) {
      const response = await initialize(url, { ...POST_HEADERS, ...(authorization !== undefined ? { authorization } : {}) });
      expect(response.status, String(authorization)).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe('Bearer realm="mcp"');
    }
    expect(servers).toHaveLength(0);
  });

  it("refuses a token option: the endpoint has no token check of its own (CLI-2b)", () => {
    expect(() => createHttpTransport({ token: "secret-token-0123" }, async () => undefined)).toThrow(/checks no token of its own/);
  });

  /** This function starts `count` sessions, 32 at a time, and gives the status of each answer. */
  async function initializeMany(url: string, count: number): Promise<number[]> {
    const statuses: number[] = [];
    for (let start = 0; start < count; start += 32) {
      const batch = Array.from({ length: Math.min(32, count - start) }, async () => (await initialize(url)).status);
      statuses.push(...(await Promise.all(batch)));
    }
    return statuses;
  }

  /** Each session is busy, as the GET stream of a live client of the SDK makes it: the limit closes no session. */
  const everyone = { has: () => true } as unknown as ReadonlySet<string>;

  it("keeps at most 256 sessions by default: the session past the limit gets 503 with Retry-After (CLI-51)", async () => {
    expect(MCP_HTTP_LIMITS.maxSessions).toBe(256);
    const { http, url } = await endpoint({}, () => everyone);
    const statuses = await initializeMany(url, MCP_HTTP_LIMITS.maxSessions);
    expect(statuses.every((status) => status === 200)).toBe(true);
    expect(http.sessions).toBe(MCP_HTTP_LIMITS.maxSessions);
    const full = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify(INITIALIZE) });
    expect(full.status).toBe(503);
    expect(full.headers.get("retry-after")).toBe(String(MCP_HTTP_LIMITS.retryAfterSeconds));
    expect(await full.json()).toMatchObject({ error: { data: { code: "SESSIONS_FULL" } } });
    expect(http.sessions).toBe(MCP_HTTP_LIMITS.maxSessions);
  }, 60_000);

  it("has no session limit with maxSessions: Infinity", async () => {
    const { http, url } = await endpoint({ maxSessions: Number.POSITIVE_INFINITY }, () => everyone);
    const statuses = await initializeMany(url, MCP_HTTP_LIMITS.maxSessions + 1);
    expect(statuses.every((status) => status === 200)).toBe(true);
    expect(http.sessions).toBe(MCP_HTTP_LIMITS.maxSessions + 1);
  }, 60_000);

  it("takes a limit of 1 or more, or Infinity", () => {
    expect(() => createHttpTransport({ maxSessions: Number.POSITIVE_INFINITY }, async () => undefined)).not.toThrow();
    expect(() => createHttpTransport({ maxSessions: 0 }, async () => undefined)).toThrow(RangeError);
    expect(() => createHttpTransport({ maxSessions: 2.5 }, async () => undefined)).toThrow(RangeError);
    expect(() => createHttpTransport({ maxSessions: Number.NaN }, async () => undefined)).toThrow(RangeError);
    expect(() => createHttpTransport({ maxBodyBytes: 0.5 }, async () => undefined)).toThrow(RangeError);
  });

  it("takes only the path of the endpoint: the host of //host/mcp is not a part to drop", async () => {
    const { http } = await endpoint();
    const answers = (target: string): boolean => {
      const res = { statusCode: 0, headersSent: false, setHeader: () => undefined, getHeader: () => undefined, end: () => undefined } as never;
      // A GET without a session: the endpoint answers its own path with a refusal
      return http.handle({ ...(request({ host: "127.0.0.1" }, "GET") as object), url: target } as never, res);
    };
    expect(answers("/mcp")).toBe(true);
    expect(answers("/mcp?x=1")).toBe(true);
    for (const target of ["//any-host/mcp", "//mcp", "/mcp/", "/a/../mcp", "/"]) expect(answers(target), target).toBe(false);
  });

  it("answers 405 with Allow for another method, and 400 for a GET or a DELETE without a session id", async () => {
    const { url } = await endpoint();
    const put = await fetch(url, { method: "PUT", headers: POST_HEADERS, body: "{}" });
    expect(put.status).toBe(405);
    expect(put.headers.get("allow")).toBe("GET, POST, DELETE");
    expect(await put.json()).toMatchObject({ error: { data: { code: "METHOD_NOT_ALLOWED" } } });
    for (const method of ["GET", "DELETE"]) expect((await fetch(url, { method, headers: POST_HEADERS })).status, method).toBe(400);
    // A session that does not exist stays a 404: the client then starts a new one
    expect((await fetch(url, { headers: { ...POST_HEADERS, "mcp-session-id": "gone" } })).status).toBe(404);
  });

  it("keeps the good session when the SDK refuses the initialize of another client", async () => {
    const { http, url } = await endpoint({ maxSessions: 1 });
    const good = (await initialize(url)).headers.get("mcp-session-id")!;
    expect((await initialize(url, { "content-type": "application/json", accept: "application/json" })).status).toBe(406);
    expect((await initialize(url, { ...POST_HEADERS, "content-type": "text/plain" })).status).toBe(415);
    const batch = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify([INITIALIZE, { ...INITIALIZE, id: 2 }]) });
    expect(batch.status).toBe(400);
    expect(http.sessions).toBe(1);
    expect((await ping(url, good)).status).toBe(200);
  });

  /** This function sends the start of a POST of a session, and gives the function that sends the rest. */
  function slowPost(url: string, session: string): { readonly status: Promise<number>; finish(): void } {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 9, method: "ping" });
    const sent = httpRequest(url, { method: "POST", headers: { ...POST_HEADERS, "mcp-session-id": session, "mcp-protocol-version": "2025-06-18", "content-length": body.length } });
    const status = new Promise<number>((resolve, reject) => {
      sent.once("error", reject);
      sent.once("response", (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
    });
    sent.write(body.slice(0, 10));
    return { status, finish: () => void sent.end(body.slice(10)) };
  }

  it("keeps a session whose request still sends its body", async () => {
    const { http, url, requests } = await endpoint({ maxSessions: 1 });
    const id = (await initialize(url)).headers.get("mcp-session-id")!;
    const slow = slowPost(url, id);
    await until(() => requests() === 2);
    // The session is busy, so the new session gets a 503 and the request in progress completes
    expect((await initialize(url)).status).toBe(503);
    slow.finish();
    expect(await slow.status).toBe(200);
    expect(http.sessions).toBe(1);
  });

  it("answers 404 when the session ends while the body of a request comes in", async () => {
    const { http, url, requests } = await endpoint();
    const id = (await initialize(url)).headers.get("mcp-session-id")!;
    const slow = slowPost(url, id);
    await until(() => requests() === 2);
    const deleted = await fetch(url, { method: "DELETE", headers: { "mcp-session-id": id, "mcp-protocol-version": "2025-06-18" } });
    expect(deleted.status).toBe(200);
    slow.finish();
    expect(await slow.status).toBe(404);
    expect(http.sessions).toBe(0);
  });

  it("keeps no session that opens during the close of the endpoint", async () => {
    let open = (): void => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const servers: SdkServer[] = [];
    const http = createHttpTransport({}, async (transport) => {
      const server = new SdkServer({ name: "late", version: "0" }, { capabilities: {} });
      servers.push(server);
      await gate;
      await server.connect(transport as unknown as SdkTransport);
    });
    const url = await listenFor((req, res) => http.handle(req, res));
    const late = initialize(url);
    await until(() => servers.length === 1);
    await http.close();
    open();
    expect((await late).status).toBe(503);
    expect(http.sessions).toBe(0);
    await until(() => servers[0]!.transport === undefined);
    // The endpoint stays closed: each later initialize gets the same answer
    expect((await initialize(url)).status).toBe(503);
  });

  it("hides the message of a request that fails with no answer, and writes it to the log", async () => {
    const written = vi.spyOn(log, "error");
    cleanups.push(() => written.mockRestore());
    const broken = async (): Promise<void> => {
      throw new Error("the password is hunter2");
    };
    const plain = createHttpTransport({}, broken);
    const url = await listenFor((req, res) => plain.handle(req, res));
    const answer = await fetch(url, { method: "POST", headers: POST_HEADERS, body: JSON.stringify(INITIALIZE) });
    expect(answer.status).toBe(500);
    expect(await answer.text()).not.toContain("hunter2");
    expect(written).toHaveBeenCalledWith("A request of the MCP endpoint failed", expect.objectContaining({ message: "the password is hunter2" }));
    // The error policy of the server of the face decides what the client reads
    const policy = createHttpTransport({}, broken, { exposeError: () => ({ code: "BROKEN", message: "try later" }) });
    const second = await listenFor((req, res) => policy.handle(req, res));
    const exposed = await fetch(second, { method: "POST", headers: POST_HEADERS, body: JSON.stringify(INITIALIZE) });
    expect(await exposed.json()).toMatchObject({ error: { message: "try later", data: { code: "BROKEN" } } });
  });

  it("writes one log record for the end of each session, with its reason and without its id", async () => {
    const written = vi.spyOn(log, "info");
    cleanups.push(() => written.mockRestore());
    const { http, url } = await endpoint({ maxSessions: 1 });
    const first = (await initialize(url)).headers.get("mcp-session-id")!;
    const second = (await initialize(url)).headers.get("mcp-session-id")!;
    await fetch(url, { method: "DELETE", headers: { "mcp-session-id": second, "mcp-protocol-version": "2025-06-18" } });
    await initialize(url);
    await http.close();
    expect(written.mock.calls.map(([, attributes]) => attributes?.["mcp.session.end"])).toEqual(["evicted", "deleted", "closed"]);
    expect(JSON.stringify(written.mock.calls)).not.toContain(first);
  });

  it("counts each end of a session by its reason, and each refusal by its code", async () => {
    const points: string[] = [];
    const instrument = (name: string) => ({ add: (_value: number, attributes: object = {}) => void points.push([name, ...Object.values(attributes)].join(" ")) });
    metrics.disable();
    metrics.setGlobalMeterProvider({ getMeter: () => ({ createCounter: instrument, createUpDownCounter: instrument }) } as unknown as MeterProvider);
    cleanups.push(() => metrics.disable());
    const { http, url } = await endpoint({ maxSessions: 1 });
    await initialize(url);
    const second = (await initialize(url)).headers.get("mcp-session-id")!;
    await fetch(url, { method: "PUT" });
    await fetch(url, { method: "DELETE", headers: { "mcp-session-id": "none" } });
    await fetch(url, { method: "DELETE", headers: { "mcp-session-id": second, "mcp-protocol-version": "2025-06-18" } });
    await initialize(url);
    await http.close();
    expect(points).toEqual([
      "procedures.mcp.sessions.ended evicted",
      "procedures.mcp.refusals METHOD_NOT_ALLOWED",
      "procedures.mcp.refusals SESSION_NOT_FOUND",
      "procedures.mcp.sessions.ended deleted",
      "procedures.mcp.sessions.ended closed",
    ]);
  });

  it("lets a page of a named origin read the answers and the session id (CORS)", async () => {
    const origin = "https://app.example";
    const { url } = await endpoint({ allowedOrigins: [origin] });
    const preflight = await fetch(url, {
      method: "OPTIONS",
      headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type, mcp-session-id, mcp-protocol-version" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET, POST, DELETE");
    expect(preflight.headers.get("access-control-allow-headers")?.toLowerCase()).toContain("mcp-session-id");
    const opened = await initialize(url, { ...POST_HEADERS, origin });
    expect(opened.status).toBe(200);
    expect(opened.headers.get("access-control-allow-origin")).toBe(origin);
    expect(opened.headers.get("access-control-expose-headers")).toContain("Mcp-Session-Id");
    expect(opened.headers.get("vary")).toMatch(/origin/i);
    // Another origin gets its refusal without a CORS header, also for a preflight
    for (const method of ["OPTIONS", "POST"]) {
      const other = await fetch(url, { method, headers: { ...POST_HEADERS, origin: "https://evil.example" }, ...(method === "POST" ? { body: "{}" } : {}) });
      expect(other.status).toBe(403);
      expect(other.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("closes the session that was idle longest: a use makes a session young again", async () => {
    let now = 1_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    cleanups.push(() => clock.mockRestore());
    const { http, url } = await endpoint({ maxSessions: 3 });
    const ids: string[] = [];
    for (let index = 0; index < 3; index++) {
      now += 1_000;
      ids.push((await initialize(url)).headers.get("mcp-session-id")!);
    }
    // The first session is the oldest, and a request makes it the youngest
    now += 1_000;
    expect((await ping(url, ids[0]!)).status).toBe(200);
    now += 1_000;
    expect((await initialize(url)).status).toBe(200);
    expect(http.sessions).toBe(3);
    now += 1_000;
    expect((await ping(url, ids[1]!)).status).toBe(404);
    expect((await ping(url, ids[0]!)).status).toBe(200);
    expect((await ping(url, ids[2]!)).status).toBe(200);
  });

  it("with maxSessions, closes the session that was idle longest, and keeps a busy session", async () => {
    let busy = new Set<string>();
    const { http, url } = await endpoint({ maxSessions: 1 }, () => busy);
    const first = (await initialize(url)).headers.get("mcp-session-id")!;
    const second = (await initialize(url)).headers.get("mcp-session-id")!;
    expect(http.sessions).toBe(1);
    // The second session closed the first one: its next request finds no session
    const gone = await fetch(url, { method: "POST", headers: { ...POST_HEADERS, "mcp-session-id": first }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }) });
    expect(gone.status).toBe(404);
    // Each session has a task in progress: a new session waits, and the answer says when to try again
    busy = new Set([second]);
    const full = await initialize(url);
    expect(full.status).toBe(503);
    expect(full.headers.get("retry-after")).toBe("5");
    expect(http.sessions).toBe(1);
  });

  it("keeps a session with an open GET stream: a client that only listens is not idle", async () => {
    const { http, url } = await endpoint({ maxSessions: 1 });
    const id = (await initialize(url)).headers.get("mcp-session-id")!;
    const listening = new AbortController();
    const stream = await fetch(url, { headers: { accept: "text/event-stream", "mcp-session-id": id }, signal: listening.signal });
    expect(stream.status).toBe(200);
    expect((await initialize(url)).status).toBe(503);
    // The stream closes: the session is idle, so a new session closes it
    listening.abort();
    await stream.body?.cancel().catch(() => undefined);
    let next = 503;
    for (let tries = 0; tries < 100 && next === 503; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      next = (await initialize(url)).status;
    }
    expect(next).toBe(200);
    expect(http.sessions).toBe(1);
  });

  it("does not pass the limit when sessions start at the same time", async () => {
    // Every session is busy, so no session closes: of five at the same time, two start and three get 503
    const everyone = { has: () => true } as unknown as ReadonlySet<string>;
    const { http, url } = await endpoint({ maxSessions: 2 }, () => everyone);
    const statuses = await Promise.all(Array.from({ length: 5 }, async () => (await initialize(url)).status));
    expect(statuses.filter((status) => status === 200)).toHaveLength(2);
    expect(statuses.filter((status) => status === 503)).toHaveLength(3);
    expect(http.sessions).toBe(2);
  });

  it("passes the allowed hosts of the policy to the face of a host", async () => {
    const host = createMcpHost({ modules: [], faces: { http: {} }, policy: { browser: { allowedHosts: ["box.local"] } } });
    await host.start();
    cleanups.push(() => host.stop());
    const url = new URL(await listenFor((req, res) => host.handleHttp(req, res)));
    const response = await fetch(url, { method: "POST", headers: { ...POST_HEADERS, host: `box.local:${url.port}` }, body: JSON.stringify(INITIALIZE) });
    expect(response.status).toBe(200);
    await response.text();
  });
});

describe("the tasks of sessions over Streamable HTTP", () => {
  function waitModule(state: { started: number; aborted: number }) {
    const wait: AnyProcedure = createProcedure()
      .path(["crawl", "wait"])
      .input(z.object({}).passthrough())
      .output(z.object({ aborted: z.boolean() }))
      .meta({ description: "wait", effects: { reads: [], writes: [] }, taskSupport: "optional" })
      .handler((async (_input: unknown, ctx: { signal?: AbortSignal }) => {
        state.started++;
        await new Promise<void>((resolve) => ctx.signal?.addEventListener("abort", () => resolve(), { once: true }));
        state.aborted++;
        return { aborted: true };
      }) as never)
      .build();
    return defineModule("http-task", [wait]);
  }

  async function host(maxRunning?: number) {
    const state = { started: 0, aborted: 0 };
    const mcpHost = createMcpHost({ modules: [waitModule(state)], faces: { http: {} }, tasks: maxRunning ? { maxRunning } : {} });
    await mcpHost.start();
    cleanups.push(() => mcpHost.stop());
    return { host: mcpHost, state, url: new URL(await listenFor((req, res) => mcpHost.handleHttp(req, res))) };
  }

  async function connect(url: URL) {
    const client = new McpClient({ name: "test", version: "0" });
    const transport = new StreamableHTTPClientTransport(url);
    await client.connect(transport as never);
    cleanups.push(() => client.close());
    return { client, transport };
  }

  const startTask = (client: McpClient) =>
    client.request({ method: "tools/call", params: { name: "crawl.wait", arguments: {}, task: {} } }, CreateTaskResultSchema).then((created) => created.task);

  it("cancels the tasks of a session that closes", async () => {
    const { host: mcpHost, state, url } = await host();
    const { client, transport } = await connect(url);
    await startTask(client);
    await until(() => state.started === 1);
    expect(mcpHost.tasks?.running()).toHaveLength(1);
    await transport.terminateSession();
    await until(() => state.aborted === 1);
    await until(() => mcpHost.tasks?.running().length === 0);
  });

  it("applies the task limit across sessions", async () => {
    const { host: mcpHost, state, url } = await host(1);
    const one = await connect(url);
    const two = await connect(url);
    expect(mcpHost.state().faces[0]?.sessions).toBe(2);
    expect((await startTask(one.client)).status).toBe("working");
    const refused = await startTask(two.client);
    expect(refused.status).toBe("failed");
    const reason = await two.client.experimental.tasks.getTaskResult(refused.taskId, CallToolResultSchema);
    expect(JSON.stringify(reason.content)).toMatch(/its limit/);
    // A session sees only its own tasks
    await expect(one.client.experimental.tasks.getTask(refused.taskId)).rejects.toThrow();
    await until(() => state.started === 1);
    expect(mcpHost.tasks?.running()).toHaveLength(1);
  });
});
