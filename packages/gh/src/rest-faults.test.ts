/**
 * The two clients of the REST API against a server that breaks its answers: a late answer, an answer that stops in the middle, a cut
 * body and a reset connection. The requests go through the real HTTP module, over TCP on the loopback address.
 */

import { createServer, type Socket } from "node:net";
import { startScriptedServer, type ScriptedReply } from "@mark1russell7/rigor-testkit/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createConditionalGet } from "./conditional-get.js";
import { createRestClient } from "./rest.js";

const TOKEN = "SECRET-TOKEN-1";
const API = "https://api.github.com";
const target = vi.hoisted(() => ({ url: "" }));

// The clients accept only an https URL. The mock sends the request of the real module to the server of the test.
vi.mock("@procedures/http", async (load) => {
  const real = await load<typeof import("@procedures/http")>();
  const settings = { ...real.DEFAULT_SETTINGS, policy: real.createHostPolicy({ allow: ["127.0.0.1"] }) };
  return { ...real, httpRequest: (input: Parameters<typeof real.httpRequest>[0], ctx: Parameters<typeof real.httpRequest>[1]) => real.httpRequest({ ...input, url: input.url.replace("https://api.github.com", target.url) }, ctx, settings) };
});

const stops: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

const BODY = JSON.stringify({ total_count: 1, text: "x".repeat(2000) });
const GOOD: ScriptedReply = { fields: { "content-type": "application/json" }, body: BODY };

/** This function starts a server whose first answer is `first`, and each later answer is good. */
async function scripted(first: ScriptedReply): Promise<void> {
  const server = await startScriptedServer({ routes: [{ path: "/runs", replies: [first, GOOD] }] });
  stops.push(() => server.close());
  target.url = server.url;
}

/** This function starts a server that breaks the connection of the first request in the middle of its body. */
async function broken(end: (socket: Socket) => void): Promise<void> {
  let count = 0;
  const open = new Set<Socket>();
  const server = createServer((socket) => {
    open.add(socket);
    socket.on("error", () => undefined);
    socket.once("data", () => {
      const head = `HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: ${BODY.length}\r\nconnection: close\r\n\r\n`;
      count += 1;
      if (count === 1) socket.write(head + BODY.slice(0, 500), () => end(socket));
      else socket.end(head + BODY);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  stops.push(() => new Promise((resolve) => {
    server.close(resolve);
    for (const socket of open) socket.destroy();
  }));
  const address = server.address();
  target.url = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}`;
}

/** The two clients, each as one function that reads the body of `/runs`. */
const CLIENTS = {
  "the REST client": () => {
    const client = createRestClient({ token: TOKEN });
    return async (signal: AbortSignal): Promise<unknown> => (await client.request({ method: "GET", path: "/runs" }, signal)).body;
  },
  "the conditional GET": () => {
    const client = createConditionalGet({ by: "test", token: TOKEN, fetch: (url, init) => fetch(url.replace(API, target.url), init) });
    return (signal: AbortSignal): Promise<unknown> => client.get("/runs", { signal });
  },
};

describe.each(Object.entries(CLIENTS))("%s with a server that breaks its answers", (_name, make) => {
  const never = new AbortController().signal;

  it("gives the whole body of a late answer that comes in parts", async () => {
    await scripted({ ...GOOD, body: [BODY.slice(0, 700), BODY.slice(700)], framing: "chunked", delayMs: 20, gapMs: 20 });
    expect(await make()(never)).toEqual(JSON.parse(BODY));
  });

  it.each([
    ["a cut body", (socket: Socket) => void socket.end()],
    ["a reset connection", (socket: Socket) => void socket.resetAndDestroy()],
  ])("gives an error with no token for %s, and the next read is good", async (_fault, end) => {
    await broken(end);
    const read = make();
    const error = await read(never).then(() => undefined, (caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(String((error as Error).stack)).not.toContain(TOKEN);
    expect(await read(never)).toEqual(JSON.parse(BODY));
  });

  it("stops at the signal when the answer stops in the middle, and the next read is good", async () => {
    await scripted({ ...GOOD, body: [BODY.slice(0, 700), BODY.slice(700)], framing: "chunked", stopAfter: 1 });
    const read = make();
    await expect(read(AbortSignal.timeout(100))).rejects.toThrow();
    expect(await read(never)).toEqual(JSON.parse(BODY));
  });
});
