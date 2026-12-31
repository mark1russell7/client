/**
 * The one server in place of the servers of other tools. A module file (`MCP_BUNDLES`) and two running
 * peers (`MCP_PEERS`) give their tools to one server. A session finds each tool with `search_tools`,
 * calls it with `call_tool`, and runs a long wait of a peer as an MCP task, as on the server of the peer.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { fakeProcess } from "@mark1russell7/service/testing";
import { withServer, type ServerRequest } from "../test/built-server.js";
import { joined, startJoinedServers, type JoinedServers } from "../test/joined-surface.js";
import { runDevToolsServer } from "./host.js";

/** The parts of an answer that the tests read. */
interface Answer {
  result?: {
    tools?: { name: string; execution?: { taskSupport?: string } }[];
    structuredContent?: Record<string, unknown>;
    content?: { type: string; text: string }[];
    isError?: boolean;
    task?: { taskId: string; status: string };
    status?: string;
  };
  error?: { message: string };
}

let folder: string;
let servers: JoinedServers;

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "mcp-surface-"));
  servers = await startJoinedServers(folder);
});

afterAll(async () => {
  await servers.close();
  rmSync(folder, { recursive: true, force: true });
});

/** This function starts the built server with the joined surface. */
const withJoined = <T>(use: (request: ServerRequest) => Promise<T>, env: Record<string, string> = {}): Promise<T> =>
  withServer(use, { MCP_BUNDLES: ["@procedures/bundle-mcp", ...servers.files].join(","), MCP_PEERS: JSON.stringify(servers.peers), ...env });

/** This function calls a tool and gives the answer. */
const callOf = (request: ServerRequest) => async (name: string, args: unknown, task?: object): Promise<Answer> =>
  (await request("tools/call", { name, arguments: args, ...(task !== undefined ? { task } : {}) })) as Answer;

async function until(check: () => boolean): Promise<void> {
  for (let tries = 0; tries < 500 && !check(); tries++) await new Promise((resolve) => setTimeout(resolve, 10));
  expect(check()).toBe(true);
}

describe("the search listing of the one server", () => {
  it("finds a tool of each other server with search_tools, and call_tool reaches that server", async () => {
    await withJoined(async (request) => {
      const call = callOf(request);
      for (const server of joined.servers) {
        const { query, expect: expected } = joined.queries.find((entry) => entry.server === server.name && entry.expect.includes(entry.first ?? ""))!;
        const found = await call("search_tools", { query, limit: 5 });
        const names = (found.result?.structuredContent?.["hits"] as { name: string }[]).map((hit) => hit.name);
        const name = names.find((hit) => expected.includes(hit));
        expect(name, `${server.name}: ${query}`).toBeDefined();
        const called = await call("call_tool", { name, input: {} });
        expect(called.result?.isError ?? false, JSON.stringify(called)).toBe(false);
        expect(JSON.parse(called.result!.content![0]!.text)).toEqual({ tool: name });
      }
    }, { MCP_LISTING: "search" });
  }, 60_000);
});

describe("a long tool of a peer on the one server", () => {
  it("says that it can run as a task, and no other tool says so", async () => {
    await withJoined(async (request) => {
      const { result } = (await request("tools/list", {})) as Answer;
      expect(result!.tools!.filter((tool) => tool.execution?.taskSupport !== undefined).map((tool) => [tool.name, tool.execution!.taskSupport])).toEqual([["resources.wait", "optional"]]);
    });
  }, 60_000);

  it("runs as a task: the client gets the task at once, and a cancel of the task stops the call on the peer", async () => {
    await withJoined(async (request) => {
      const call = callOf(request);
      const done = (await call("resources.wait", {}, {})).result!.task!;
      expect(JSON.parse(((await request("tasks/result", { taskId: done.taskId })) as Answer).result!.content![0]!.text)).toEqual({ tool: "resources.wait" });

      const before = servers.traces.length;
      const held = (await call("resources.wait", { hold: true }, {})).result!.task!;
      // The cancel must find the call on the peer, not on its way to the peer
      await until(() => servers.traces.length > before);
      expect(held.status).toBe("working");
      expect(((await request("tasks/get", { taskId: held.taskId })) as Answer).result!.status).toBe("working");
      expect(servers.stopped).toEqual([]);
      await request("tasks/cancel", { taskId: held.taskId });
      await until(() => servers.stopped.includes("resources.wait"));
    });
  }, 60_000);
});

describe("a tool that requires a task", () => {
  it.each(["full", "search"])("also runs as a normal call on the one server (listing: %s)", async (listing) => {
    const file = join(folder, "required.mjs");
    writeFileSync(file, `
const any = { "~standard": { version: 1, vendor: "test", validate: (value) => ({ value }) }, "~jsonSchema": { type: "object" } };
const metadata = { description: "This procedure takes a long time.", effects: { reads: [], writes: [] }, taskSupport: "required" };
export default { name: "long", procedures: [{ path: ["long", "crawl"], input: any, output: any, metadata, handler: () => ({ done: true }) }] };
`);
    await withServer(async (request) => {
      const call = callOf(request);
      const answer = listing === "search" ? await call("call_tool", { name: "long.crawl", input: {} }) : await call("long.crawl", {});
      expect(answer.error).toBeUndefined();
      expect(JSON.parse(answer.result!.content![0]!.text)).toEqual({ done: true });
    }, { MCP_BUNDLES: file, ...(listing === "search" ? { MCP_LISTING: listing } : {}) });
  }, 60_000);
});

describe("the trace of a task of a peer", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("goes from the request of the session to the call on the peer", async () => {
    const proc = fakeProcess();
    const config = { bundles: servers.files, peers: servers.peers, serverName: "surface-test", serverVersion: "0", debug: false, toolTimeoutMs: 0, http: { port: 0 } };
    const { life, url } = await runDevToolsServer(config, { process: proc });
    const traceId = "0af7651916cd43dd8448eb211c80319c";
    const post = async (body: object, headers: Record<string, string> = {}) => {
      const response = await fetch(url!, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
        body: JSON.stringify({ jsonrpc: "2.0", ...body }),
      });
      return { session: response.headers.get("mcp-session-id") ?? "", text: await response.text() };
    };
    const { session } = await post({ id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
    await capture.reset();

    const headers = { "mcp-session-id": session, traceparent: `00-${traceId}-b7ad6b7169203331-01` };
    const { text } = await post({ id: 2, method: "tools/call", params: { name: "resources.wait", arguments: {}, task: {} } }, headers);
    const { taskId } = JSON.parse(text.slice(text.indexOf("{"))).result.task as { taskId: string };
    await post({ id: 3, method: "tasks/result", params: { taskId } }, { "mcp-session-id": session });

    // The one server has a CLIENT span of the forwarded call, and the handler of the peer runs in the same trace
    const client = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT && span.name === "resources.wait");
    expect(client.map((span) => span.spanContext().traceId)).toEqual([traceId]);
    expect(servers.traces.at(-1)).toEqual({ key: "resources.wait", traceId });

    proc.signal("SIGTERM");
    await life.done;
  }, 60_000);
});
