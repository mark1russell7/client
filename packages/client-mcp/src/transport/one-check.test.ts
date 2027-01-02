/**
 * One check for each request on the MCP faces (CLI-2b).
 *
 * The standalone face is an MCP host that serves Streamable HTTP on a listener of the service
 * (`httpTransport(...).mount()`), without the procedures host: `mark mcp --http` and
 * `mcp-dev-tools`. Before, the token of that face was checked only by the face itself. Now the
 * token of the face is the token of the server of the host, and the admission of the server
 * checks each HTTP request one time. A tool call uses the admission of its HTTP request.
 *
 * The test counts each run of the checks: the browser checks (the Host header and the origin) and
 * the admission (the request hook, or the authenticate function). A request without a token, or
 * with a foreign Host or Origin, is still refused.
 */

import { describe, it, expect, afterEach } from "vitest";
import { createServer, request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import * as z from "zod";
import { localDev, service } from "@mark1russell7/service";
import { httpTransport } from "@mark1russell7/service/http";
import { fakeProcess } from "@mark1russell7/service/testing";
import {
  ProcedureServer,
  createProcedure,
  createRegistry,
  defineModule,
  hostPolicy,
  procedureServerOptions,
  seconds,
  type AnyProcedure,
  type BrowserGuardOptions,
  type PrincipalOf,
  type RequestHandler,
} from "@procedures/client";
import { createMcpHost, type McpHostOptions } from "../host.js";
import { mcpFace } from "../face.js";
import { McpServerTransport } from "./mcp-transport.js";

const TOKEN = "one-check-token-0123456789";
const APP = "http://app.test";

const whoAmI: AnyProcedure = createProcedure()
  .path(["who", "am"])
  .input(z.object({}).passthrough())
  .output(z.unknown())
  .meta({ description: "who am I", effects: { reads: [], writes: [] } })
  .handler(async (_input, ctx) => ({ principal: ctx.principal ?? null }))
  .build();

const whoModule = defineModule("one-check", [whoAmI]);

let cleanups: Array<() => Promise<unknown> | unknown> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

interface Counts {
  admissions: number;
  origins: number;
  hosts: number;
}

/** The browser checks of the policy, with counts. The core check calls each rule one time for a request. */
function countedBrowser(counts: Counts): BrowserGuardOptions {
  const allowedHosts = new Proxy(["app.test"], {
    get(target, key, receiver) {
      if (key === "includes" || key === "some") counts.hosts++;
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  return {
    allowedOrigins: (origin: string) => {
      counts.origins++;
      return origin === APP;
    },
    allowedHosts,
  };
}

/**
 * The standalone face: an MCP host with Streamable HTTP on a listener of the service, as
 * `runDevToolsServer()` builds it for `mark mcp --http`. It gives the URL of the endpoint.
 */
async function standalone(options: McpHostOptions): Promise<{ url: string; port: number }> {
  const host = createMcpHost({ modules: [whoModule], ...options });
  const listener = httpTransport(
    createServer(),
    { server_idle_close: seconds(5), server_idle_sweep_interval: seconds(1), server_retry_after: seconds(1) },
    { listen: { port: 0, host: "127.0.0.1" } },
  );
  listener.mount((req, res) => host.handleHttp(req, res));
  const svc = host
    .declare(service("one-check").profile(localDev))
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(30));
  svc.server("one-check.listen", listener.knobs, listener);
  const proc = fakeProcess();
  const life = await svc.run({ process: proc });
  cleanups.push(async () => {
    proc.signal("SIGTERM");
    await life.done;
  });
  const { port } = listener.server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/mcp`, port };
}

const MCP_HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };
const INITIALIZE = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "one-check", version: "0" } } };
const INITIALIZED = { jsonrpc: "2.0", method: "notifications/initialized" };
const CALL = { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "who.am", arguments: {} } };

/** The answer of a raw HTTP request: the status, the headers and the text of the body. */
interface Answer {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly text: string;
}

/**
 * A raw HTTP request of `node:http`, on a new connection. Unlike `fetch`, it sends the `Host`
 * header that the test gives, so the test can send a foreign host name.
 */
function send(url: string, method: string, headers: Record<string, string>, body?: string): Promise<Answer> {
  const target = new URL(url);
  const length = body !== undefined ? { "content-length": String(Buffer.byteLength(body)) } : {};
  return new Promise((resolve, reject) => {
    const req = request({ host: target.hostname, port: target.port, path: target.pathname, method, headers: { ...headers, ...length }, agent: false }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** The first value of a header of an answer, or null. */
const headerOf = (answer: Answer, name: string): string | null => [answer.headers[name]].flat()[0] ?? null;

/** A JSON-RPC request to the endpoint: the status, the session and the message of the answer (JSON, or one server-sent event). */
async function post(url: string, body: unknown, headers: Record<string, string>): Promise<{ status: number; session: string | null; wwwAuthenticate: string | null; message: Record<string, unknown> | undefined }> {
  const answer = await send(url, "POST", { ...MCP_HEADERS, ...headers }, JSON.stringify(body));
  const data = answer.text.split(/\r?\n/).find((line) => line.startsWith("data: "));
  const json = answer.text.startsWith("{") ? answer.text : data?.slice("data: ".length);
  return {
    status: answer.status,
    session: headerOf(answer, "mcp-session-id"),
    wwwAuthenticate: headerOf(answer, "www-authenticate"),
    message: json ? (JSON.parse(json) as Record<string, unknown>) : undefined,
  };
}

/** The principal that the tool `who.am` gives in an answer. */
function principalOfTool(message: Record<string, unknown> | undefined): unknown {
  const result = message?.["result"] as { content?: Array<{ text?: string }> } | undefined;
  return (JSON.parse(result?.content?.[0]?.text ?? "null") as { principal?: unknown } | null)?.principal;
}

/** The counts since the last call of the function. */
function delta(counts: Counts): () => Counts {
  let last = { ...counts };
  return () => {
    const now = { admissions: counts.admissions - last.admissions, origins: counts.origins - last.origins, hosts: counts.hosts - last.hosts };
    last = { ...counts };
    return now;
  };
}

describe("the owner of a session", () => {
  it("gives the session of a principal to no other principal, and keeps it for a new token of its owner", async () => {
    const people: Readonly<Record<string, string>> = { "Bearer a1": "alice", "Bearer a2": "alice", "Bearer b1": "bob", "Bearer c1": "alice" };
    const lines: unknown[] = [];
    const { url } = await standalone({
      serverOptions: { logger: { log: (level, message, fields) => void lines.push({ level, message, fields }) } },
      policy: {
        principalOf: ({ headers }) => {
          const id = people[String(headers?.["authorization"])];
          return id === undefined ? undefined : { principal: { id, via: headers?.["authorization"] === "Bearer c1" ? "other" : "test" } };
        },
      },
      faces: { http: {} },
    });
    const as = (token: string, session?: string | null) => ({ authorization: `Bearer ${token}`, ...(session ? { "mcp-session-id": session } : {}) });
    const { session } = await post(url, INITIALIZE, as("a1"));
    expect((await post(url, INITIALIZED, as("a1", session))).status).toBe(202);

    const foreign = await post(url, CALL, as("b1", session));
    expect(foreign).toMatchObject({ status: 404, message: { error: { data: { code: "SESSION_NOT_FOUND" } } } });
    // The same id from another authentication is another principal
    expect((await post(url, CALL, as("c1", session))).status).toBe(404);
    for (const method of ["GET", "DELETE"]) expect((await send(url, method, { ...MCP_HEADERS, ...as("b1", session) })).status, method).toBe(404);
    // The log tells each refusal to the operator, without the id of the session
    const refusal = { level: "warn", message: expect.stringContaining("session of another principal") as unknown, fields: { transport: "mcp", code: "SESSION_NOT_FOUND" } };
    expect(lines).toEqual([refusal, refusal, refusal, refusal]);
    expect(JSON.stringify(lines)).not.toContain(session);
    // The answer is the answer of a session that is not there, so it does not confirm the id
    expect(foreign.message).toEqual((await post(url, CALL, as("b1", "no-such-session"))).message);
    expect(lines).toHaveLength(4);

    // The session still works for its owner, also with another token
    for (const token of ["a1", "a2"]) expect(principalOfTool((await post(url, CALL, as(token, session))).message)).toMatchObject({ id: "alice" });
    expect((await send(url, "DELETE", { ...MCP_HEADERS, ...as("a2", session) })).status).toBe(200);
  });

  it("binds the session of a handler with identify() and no admission(), also when the check gives an error", async () => {
    const lines: unknown[] = [];
    const handler: RequestHandler = {
      logger: { log: (level, message) => void lines.push({ level, message }) },
      handle: (given) => Promise.resolve({ id: given.id, status: { type: "success", code: 200 }, payload: {}, metadata: {} }),
      identify: ({ headers }) => (headers?.["x-user"] === "broken" ? Promise.reject(new Error("no store")) : Promise.resolve({ id: String(headers?.["x-user"]), via: "test" })),
    };
    const mcp = new McpServerTransport(handler, { registry: createRegistry(whoModule), transport: "http" });
    await mcp.start();
    cleanups.push(() => mcp.stop());
    const listener = createServer((req, res) => void mcp.handleHttp(req, res));
    await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
    cleanups.push(() => new Promise<void>((resolve) => void listener.close(() => resolve())));
    const url = `http://127.0.0.1:${String((listener.address() as AddressInfo).port)}/mcp`;

    const { session } = await post(url, INITIALIZE, { "x-user": "alice" });
    for (const [user, status] of [["bob", 404], ["broken", 500]] as const) expect((await send(url, "DELETE", { ...MCP_HEADERS, "x-user": user, "mcp-session-id": session! })).status, user).toBe(status);
    // A failed check opens no session: its owner is not known. The answer does not have the text of the error
    const failed = await post(url, INITIALIZE, { "x-user": "broken" });
    expect(failed).toMatchObject({ status: 500, session: null });
    expect(JSON.stringify(failed.message)).not.toContain("no store");
    expect(lines).toContainEqual({ level: "error", message: "The check of the credentials of a request failed" });
    expect((await send(url, "DELETE", { ...MCP_HEADERS, "x-user": "alice", "mcp-session-id": session! })).status).toBe(200);
  });
});

describe("one check for each request on the standalone MCP face (CLI-2b)", () => {
  it("gives the token of the face to the server: one browser check and one admission for each HTTP request, and none more for a tool call", async () => {
    const counts: Counts = { admissions: 0, origins: 0, hosts: 0 };
    // As mcp-dev-tools: the token only on the HTTP face. The authenticate function counts the admissions that pass.
    const { url, port } = await standalone({
      policy: { browser: countedBrowser(counts) },
      serverOptions: {
        authenticate: () => {
          counts.admissions++;
          return { id: "agent", via: "token" };
        },
      },
      faces: { http: { token: TOKEN } },
    });
    const since = delta(counts);
    const page = { host: `app.test:${port}`, origin: APP };
    const signed = { ...page, authorization: `Bearer ${TOKEN}` };

    const opened = await post(url, INITIALIZE, signed);
    expect(opened.status).toBe(200);
    expect(since()).toEqual({ admissions: 1, origins: 1, hosts: 1 });
    const session = { ...signed, "mcp-session-id": opened.session! };
    expect((await post(url, INITIALIZED, session)).status).toBe(202);
    expect(since()).toEqual({ admissions: 1, origins: 1, hosts: 1 });
    const called = await post(url, CALL, session);
    expect(principalOfTool(called.message)).toEqual({ id: "agent", via: "token" });
    // The tool call uses the admission of its HTTP request: one admission, not two
    expect(since()).toEqual({ admissions: 1, origins: 1, hosts: 1 });

    // Without the token or with a wrong one: 401 with the scheme, and no admission passes
    for (const headers of [page, { ...page, authorization: "Bearer wrong" }]) {
      const refused = await post(url, INITIALIZE, headers);
      expect(refused).toMatchObject({ status: 401, wwwAuthenticate: 'Bearer realm="mcp"', message: { error: { data: { code: "UNAUTHORIZED" } } } });
    }
    expect(since()).toEqual({ admissions: 0, origins: 2, hosts: 2 });
    // Each request of a session keeps its check: a call and the GET stream without the token
    const { authorization: _authorization, ...withoutToken } = session;
    expect((await post(url, CALL, withoutToken)).status).toBe(401);
    expect((await send(url, "GET", { ...withoutToken, accept: "text/event-stream" })).status).toBe(401);
    expect(since().admissions).toBe(0);
    // A foreign Host or Origin: the browser check refuses the request before the admission
    expect((await post(url, INITIALIZE, { ...signed, host: `attacker.example:${port}` })).status).toBe(403);
    expect(since()).toEqual({ admissions: 0, origins: 0, hosts: 1 });
    expect((await post(url, INITIALIZE, { ...signed, origin: "https://evil.example" })).status).toBe(403);
    expect(since()).toEqual({ admissions: 0, origins: 1, hosts: 1 });
  });

  it("gives a cookie-style token its principal, with one run of the request hook for each HTTP request", async () => {
    let runs = 0;
    // The token in a cookie, as an app does
    const principalOf: PrincipalOf = ({ cookies = {} }) => {
      runs++;
      const token = cookies["app_token"];
      return token !== undefined ? { bearer: token } : undefined;
    };
    const { url } = await standalone({ policy: { token: TOKEN, principalOf, browser: { allowedOrigins: [APP] } }, faces: { http: {} } });
    const cookie = `app_token=${TOKEN}`;
    const opened = await post(url, INITIALIZE, { cookie, origin: APP });
    expect(opened.status).toBe(200);
    const session = { cookie, origin: APP, "mcp-session-id": opened.session! };
    await post(url, INITIALIZED, session);
    expect(principalOfTool((await post(url, CALL, session)).message)).toEqual({ id: "token", via: "token" });
    // Three HTTP requests: three runs of the hook, and the tool call adds none
    expect(runs).toBe(3);
    expect((await post(url, INITIALIZE, { cookie: "app_token=wrong", origin: APP })).status).toBe(401);
    expect((await post(url, INITIALIZE, { origin: APP })).status).toBe(401);
    // A cookie needs a named origin (CSRF): a page of another origin is refused before the hook
    const before = runs;
    expect((await post(url, INITIALIZE, { cookie, origin: "https://evil.example" })).status).toBe(403);
    expect(runs).toBe(before);
  });

  it("gives a session cookie its user and a request without a session the anonymous principal, and refuses at initialize when the accounts are not ready", async () => {
    let runs = 0;
    let ready = true;
    const anonymous = { id: "anonymous", via: "anonymous", claims: {} };
    const sessions = new Map([["session-of-alice", "alice"]]);
    // The shape of the accounts mode of a session hook
    const principalOf: PrincipalOf = async ({ cookies = {} }) => {
      runs++;
      if (!ready) throw Object.assign(new Error("accounts are not ready"), { code: "UNAVAILABLE", retryable: true });
      const user = sessions.get(cookies["better-auth.session_token"] ?? "");
      return { principal: user !== undefined ? { id: user, via: "better-auth" } : anonymous };
    };
    const { url } = await standalone({ policy: { principalOf, browser: { allowedOrigins: [APP] } }, faces: { http: {} } });
    for (const [headers, principal] of [
      [{ cookie: "better-auth.session_token=session-of-alice", origin: APP }, { id: "alice", via: "better-auth" }],
      [{ origin: APP }, anonymous],
      [{ cookie: "better-auth.session_token=forged", origin: APP }, anonymous],
    ] as const) {
      const before = runs;
      const opened = await post(url, INITIALIZE, headers);
      expect(opened.status, principal.id).toBe(200);
      const session = { ...headers, "mcp-session-id": opened.session! };
      await post(url, INITIALIZED, session);
      expect(principalOfTool((await post(url, CALL, session)).message), principal.id).toEqual(principal);
      expect(runs - before, principal.id).toBe(3);
    }
    // Accounts that are not ready: 401 at initialize, with the scheme
    ready = false;
    expect(await post(url, INITIALIZE, { origin: APP })).toMatchObject({ status: 401, wwwAuthenticate: 'Bearer realm="mcp"' });
  });

  it("refuses two tokens for one host, and gives the token of the face to the policy", () => {
    expect(() => createMcpHost({ modules: [whoModule], policy: { token: "one" }, faces: { http: { token: "two" } } })).toThrow(/one token/);
    expect(createMcpHost({ modules: [whoModule], faces: { http: { token: TOKEN } } }).policy.token).toBe(TOKEN);
    expect(createMcpHost({ modules: [whoModule], policy: { token: TOKEN }, faces: { http: { token: TOKEN } } }).policy.token).toBe(TOKEN);
  });
});

describe("one check for each request on the MCP face of a host (CLI-2b)", () => {
  it("refuses a token of the face that is not the token of the policy, and a handler without admission() when the policy checks credentials", () => {
    const registry = createRegistry(whoModule);
    const policy = hostPolicy({ token: TOKEN });
    const server = new ProcedureServer(procedureServerOptions(policy, registry));
    expect(() => mcpFace({ token: "another-token" })({ handler: server, registry, policy })).toThrow(/token of the host policy/);
    expect(() => mcpFace({ token: TOKEN })({ handler: server, registry, policy })).not.toThrow();
    // A handler without admission() cannot check each request: the face does not start without a check
    const bare = { handle: server.handle.bind(server) };
    expect(() => mcpFace()({ handler: bare, registry, policy })).toThrow(/needs admission\(\)/);
    expect(() => mcpFace()({ handler: bare, registry, policy: hostPolicy({}) })).not.toThrow();
  });
});
