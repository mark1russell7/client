/**
 * The end of a call, the text of its errors and the rules of a redirect. The peers are TCP servers
 * that write the bytes of each answer themselves, because a server of `node:http` cannot give a
 * wrong answer. The allowlist names 127.0.0.1, and a fake resolver gives the other names.
 */

import { createServer, type AddressInfo, type Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createHostFetch } from "./host-fetch.js";
import { longFetch } from "./long-fetch.js";
import { badUrlForMessage, urlForMessage } from "./message-url.js";
import { httpSettings } from "./module.js";
import { httpNdjson } from "./procedures/http/ndjson.js";
import { httpRequest } from "./procedures/http/request.js";
import { httpSse } from "./procedures/http/sse.js";

const closes: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closes.splice(0)) await close();
});

/** One request that a peer got. */
interface Got {
  readonly method: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/** This function starts a peer that gives each complete request to `onRequest`. It gives the port. */
async function peer(onRequest: (socket: Socket, got: Got) => void): Promise<number> {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    let text = "";
    socket.on("data", (chunk: Buffer) => {
      text += chunk.toString("latin1");
      const end = text.indexOf("\r\n\r\n");
      if (end === -1) return;
      const [first = "", ...lines] = text.slice(0, end).split("\r\n");
      const headers = Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf(":")).toLowerCase(), line.slice(line.indexOf(":") + 1).trim()]));
      const body = text.slice(end + 4);
      if (body.length < Number(headers["content-length"] ?? 0)) return;
      text = "";
      const [method = "", path = ""] = first.split(" ");
      onRequest(socket, { method, path, headers, body });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  closes.push(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return (server.address() as AddressInfo).port;
}

/** A name of the tests is at 127.0.0.1. Each other name has no address. */
const settings = httpSettings({
  allow: ["127.0.0.1"],
  resolve: async (name) => {
    if (name === "other.test") return [{ address: "127.0.0.1", family: 4 }];
    throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${name}`), { code: "ENOTFOUND" });
  },
});

const hostFetch = createHostFetch({ allow: ["127.0.0.1"] });

/** The error of a call. A call that is open after 2 seconds gives the text "open". */
async function endOf(call: Promise<unknown>): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const open = new Promise<string>((resolve) => (timer = setTimeout(() => resolve("open"), 2000)));
  const end = await Promise.race([
    call.then(
      () => "a result",
      (error: unknown) => error,
    ),
    open,
  ]);
  clearTimeout(timer);
  return end;
}

describe("a call always ends", () => {
  const switches = {
    "a 101 with an Upgrade header": "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
    "a 101 with no Upgrade header": "HTTP/1.1 101 Switching Protocols\r\n\r\n",
  };

  it.each(Object.entries(switches))("ends with CONNECTION for %s", async (_name, answer) => {
    const port = await peer((socket) => socket.write(answer));
    expect(await endOf(httpRequest({ url: `http://127.0.0.1:${port}/`, timeoutMs: 1500 }, {}, settings))).toMatchObject({ code: "CONNECTION" });
    expect(await endOf(httpSse({ url: `http://127.0.0.1:${port}/` }, {}, settings))).toMatchObject({ code: "CONNECTION" });
  });

  it("closes the connection of a 101", async () => {
    let closed: (() => void) | undefined;
    const gone = new Promise<void>((resolve) => (closed = resolve));
    const port = await peer((socket) => {
      socket.once("close", () => closed?.());
      socket.write(switches["a 101 with an Upgrade header"]);
    });
    await endOf(httpRequest({ url: `http://127.0.0.1:${port}/` }, {}, settings));
    await gone;
  });

  it("ends the fetch for a host and the fetch with no time limit at a 101", async () => {
    const port = await peer((socket) => socket.write(switches["a 101 with an Upgrade header"]));
    expect(await endOf(hostFetch(`http://127.0.0.1:${port}/`))).toMatchObject({ code: "CONNECTION" });
    expect(await endOf(longFetch(`http://127.0.0.1:${port}/`))).toBeInstanceOf(TypeError);
  });

  it("gives ABORTED for a signal that aborted before the call, and leaves no promise without a handler", async () => {
    const lost: unknown[] = [];
    const onLost = (reason: unknown): void => void lost.push(reason);
    process.on("unhandledRejection", onLost);
    try {
      const signal = AbortSignal.abort(new Error("gone"));
      // A refused host and a name with no address: the two rejections of the host check
      for (const url of ["http://10.0.0.1/", "http://nowhere.test/"]) {
        expect(await endOf(httpRequest({ url }, { signal }, settings))).toMatchObject({ code: "ABORTED" });
        expect(await endOf(hostFetch(url, { signal }))).toMatchObject({ message: "gone" });
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    } finally {
      process.off("unhandledRejection", onLost);
    }
    expect(lost).toEqual([]);
  });
});

describe("an error status of a stream call", () => {
  /** A 401 whose body has 6 of 100 bytes, on a connection that stays open. */
  const open401 = (): Promise<number> => peer((socket) => socket.write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 100\r\n\r\nno key"));

  it.each([
    ["http.sse", httpSse],
    ["http.ndjson", httpNdjson],
  ])("%s gives the status and the start of the body when the body does not end", async (key, procedure) => {
    const port = await open401();
    const error = await endOf(procedure({ url: `http://127.0.0.1:${port}/` }, {}, settings));
    expect(error).toMatchObject({ code: "HTTP_STATUS", status: 401, message: `${key}: the server answered 401 Unauthorized: no key` });
  });

  it("gives the status when a time limit passes during the read of the body", async () => {
    const url = `http://127.0.0.1:${await open401()}/`;
    expect(await endOf(httpSse({ url, idleTimeoutMs: 150 }, {}, settings))).toMatchObject({ code: "HTTP_STATUS", status: 401 });
    expect(await endOf(httpNdjson({ url, timeoutMs: 150 }, {}, settings))).toMatchObject({ code: "HTTP_STATUS", status: 401 });
  });

  it("gives ABORTED when the caller aborts during the read of the body", async () => {
    const abort = new AbortController();
    const port = await peer((socket) => {
      socket.write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 100\r\n\r\nno key");
      setTimeout(() => abort.abort(), 100);
    });
    expect(await endOf(httpSse({ url: `http://127.0.0.1:${port}/` }, { signal: abort.signal }, settings))).toMatchObject({ code: "ABORTED" });
  });
});

describe("the URL in a message", () => {
  const SECRETS = /hunter2|topsecret|abc123/;

  it("has no user name, no password, no query and no fragment", () => {
    expect(urlForMessage(new URL("https://ann:hunter2@example.com:8443/a/b?token=abc123#topsecret"))).toBe("https://example.com:8443/a/b");
    expect(urlForMessage(new URL("data:text/plain,topsecret"))).toBe("data:");
    expect(badUrlForMessage("/a/b?token=abc123")).toBe('"/a/b"');
    expect(badUrlForMessage("/a/b#topsecret")).toBe('"/a/b"');
    expect(badUrlForMessage("no url")).toBe('"no url"');
    expect(badUrlForMessage("http://ann:hunter2@bad host/")).not.toMatch(SECRETS);
    expect(badUrlForMessage("http://ann:hun?ter@bad host/")).not.toMatch(/hun|ter/);
  });

  it.each([
    ["http://ann:hunter2@bad host/?token=abc123", "BAD_URL"],
    ["ftp://ann:hunter2@example.com/a?token=abc123", "BAD_URL"],
    ["http://ann:hunter2@10.0.0.9/a?token=abc123", "FORBIDDEN"],
  ])("the error of the URL %s shows no secret", async (url, code) => {
    const error = (await endOf(httpRequest({ url }, {}, settings))) as Error;
    expect(error).toMatchObject({ code });
    expect(error.message).not.toMatch(SECRETS);
  });

  it.each([
    ["http://ann:hunter2@10.0.0.9/signed?token=abc123", undefined, "FORBIDDEN", "http://10.0.0.9/signed"],
    ["http://ann:hunter2@other.test/signed?token=abc123", "error", "REDIRECT", "http://other.test/signed"],
    ["/signed?token=abc123", "error", "REDIRECT", "/signed"],
    ["http://ann:hunter2@bad host/?token=abc123", "error", "REDIRECT", "redirect"],
    ["http://ann:hunter2@bad host/?token=abc123", undefined, "BAD_URL", "is not a URL"],
    ["ftp://ann:hunter2@other.test/signed?token=abc123", undefined, "BAD_URL", "ftp://other.test/signed"],
  ] as const)("the error of a redirect to %s (redirect: %s) shows no secret", async (location, redirect, code, shown) => {
    const port = await peer((socket) => socket.end(`HTTP/1.1 302 Found\r\nLocation: ${location}\r\nContent-Length: 0\r\n\r\n`));
    const error = (await endOf(httpRequest({ url: `http://127.0.0.1:${port}/`, redirect }, {}, settings))) as Error;
    expect(error).toMatchObject({ code });
    expect(error.message).toContain(shown);
    expect(error.message).not.toMatch(SECRETS);
  });

  it("the error of a POST to a text that is not a URL shows no secret, also in its causes", async () => {
    const error = (await endOf(hostFetch("http://ann:hunter2@bad host/", { method: "POST", body: "x" }))) as Error;
    expect(error.message).toContain("is not a URL");
    expect(`${error.message} ${JSON.stringify(error.cause)} ${(error.cause as { input?: string } | undefined)?.input}`).not.toMatch(SECRETS);
  });
});

describe("the rules of a redirect", () => {
  const SECRET_HEADERS = { Authorization: "Bearer s", Cookie: "a=1", "Proxy-Authorization": "Basic s" };
  const cases = [301, 302, 303, 307, 308].flatMap((status) =>
    (["GET", "HEAD", "POST", "PUT", "DELETE"] as const).flatMap((method) => [true, false].map((same) => ({ status, method, same }))),
  );

  it.each(cases)("$status after $method, same origin: $same", async ({ status, method, same }) => {
    const gots: Got[] = [];
    const port = await peer((socket, got) => {
      gots.push(got);
      const location = same ? "/next" : `http://other.test:${port}/next`;
      socket.end(gots.length === 1 ? `HTTP/1.1 ${status} Moved\r\nLocation: ${location}\r\nContent-Length: 0\r\n\r\n` : "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
    });
    const withBody = method === "POST" || method === "PUT";
    await httpRequest({ url: `http://127.0.0.1:${port}/first`, method, headers: { ...SECRET_HEADERS, "X-Keep": "1" }, ...(withBody ? { body: "payload" } : {}) }, {}, settings);

    // The rule of fetch: a 303 makes a GET of each method other than HEAD, and a 301 or a 302 makes a GET of a POST
    const toGet = status === 303 ? method !== "HEAD" : (status === 301 || status === 302) && method === "POST";
    const second = gots[1]!;
    expect(gots).toHaveLength(2);
    expect(second).toMatchObject({ path: "/next", method: toGet ? "GET" : method, body: withBody && !toGet ? "payload" : "" });
    expect(second.headers["content-type"]).toBe(withBody && !toGet ? "text/plain; charset=utf-8" : undefined);
    expect(second.headers["x-keep"]).toBe("1");
    expect([second.headers["authorization"], second.headers["cookie"], second.headers["proxy-authorization"]]).toEqual(
      same ? ["Bearer s", "a=1", "Basic s"] : [undefined, undefined, undefined],
    );
  });

  it("sends the user name and the password of the URL as a Basic header, and a header of the input wins", async () => {
    const gots: Got[] = [];
    const port = await peer((socket, got) => {
      gots.push(got);
      socket.end("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
    });
    const url = `http://ann:p%40ss@127.0.0.1:${port}/`;
    const output = await httpRequest({ url }, {}, settings);
    await httpRequest({ url, headers: { Authorization: "Bearer own" } }, {}, settings);
    expect(gots.map((got) => got.headers["authorization"])).toEqual([`Basic ${Buffer.from("ann:p@ss").toString("base64")}`, "Bearer own"]);
    expect(output.url).toBe(`http://127.0.0.1:${port}/`);
  });
});
