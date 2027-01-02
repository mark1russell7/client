/** The bodies and the streams: a response with no body, the byte order mark, the cost of a long event, and the maximum of one line or one event. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { createRegistry, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { createHostFetch } from "./host-fetch.js";
import { createHttpModule, type HttpModuleOptions } from "./module.js";
import { sseEvents } from "./parsers.js";
import type { HttpJsonOutput, HttpRequestOutput } from "./types.js";

const MARK = Buffer.from([0xef, 0xbb, 0xbf]);
const LARGE = String(50 * 1024 * 1024);
const asked: string[] = [];
/** The method and the body of the last request. */
let last = { method: "", body: "" };

const ROUTES: Readonly<Record<string, (res: ServerResponse) => void>> = {
  "/large": (res) => res.writeHead(200, { "content-length": LARGE }).end(),
  "/not-modified": (res) => res.writeHead(304, { "content-length": LARGE }).end(),
  "/mark": (res) => res.writeHead(200, { "content-type": "application/json" }).end(Buffer.concat([MARK, Buffer.from('{"a":"é"}')])),
  "/line": (res) => res.writeHead(200).end(`${JSON.stringify("x".repeat(200))}\n`),
  "/event": (res) => res.writeHead(200, { "content-type": "text/event-stream" }).end(`data: ${"x".repeat(200)}\n\n`),
  "/br": (res) => res.writeHead(200, { "content-encoding": "br" }).end(brotliCompressSync("text of br")),
  "/deflate": (res) => res.writeHead(200, { "content-encoding": "deflate" }).end(deflateSync("text of deflate")),
  "/gzip": (res) => res.writeHead(200, { "content-encoding": "x-gzip" }).end(gzipSync("text of gzip")),
  "/raw-location": (res) => {
    // The bytes of the header are raw UTF-8, as some servers write them
    res.socket?.end(Buffer.from("HTTP/1.1 302 Found\r\nLocation: /café?q=né\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", "utf8"));
  },
};

const server = createServer((req, res) => {
  const path = req.url ?? "/";
  asked.push(path);
  const parts: Buffer[] = [];
  req.on("data", (part: Buffer) => parts.push(part));
  req.on("end", () => {
    last = { method: req.method ?? "", body: Buffer.concat(parts).toString("utf8") };
    const route = ROUTES[path];
    const moved = /^\/moved\/(\d+)$/.exec(path);
    if (route) route(res);
    else if (moved) res.writeHead(Number(moved[1]), { location: "/here" }).end();
    else res.end(path);
  });
});
let base = "";
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const registryOf = (options: HttpModuleOptions = {}): ProcedureRegistry => createRegistry(createHttpModule({ allow: ["127.0.0.1"], ...options }));
const hostFetch = createHostFetch({ allow: ["127.0.0.1"] });

async function call<T>(key: string, input: object, registry = registryOf()): Promise<T> {
  const path = key.split(".");
  return outputValue(await invokePath<T>(path, input, { registry }), path);
}

/** This function reads each item of a stream procedure. */
async function read(key: string, input: object, options?: HttpModuleOptions): Promise<unknown[]> {
  const output = await invokePath(key.split("."), input, { registry: registryOf(options) });
  if (output.kind !== "stream") throw new Error(`${key} gave no stream`);
  const items: unknown[] = [];
  for await (const item of output.items) items.push(item);
  return items;
}

describe("a response with no body", () => {
  it("gives the headers of a HEAD request for a file larger than the limit", async () => {
    const output = await call<HttpRequestOutput>("http.request", { url: `${base}/large`, method: "HEAD" });
    expect(output).toMatchObject({ status: 200, body: "", bytes: 0, headers: { "content-length": LARGE } });
    const response = await hostFetch(`${base}/large`, { method: "HEAD" });
    expect(response.headers["content-length"]).toBe(LARGE);
  });

  it("gives a 304 that tells the size of the file", async () => {
    expect(await call<HttpRequestOutput>("http.request", { url: `${base}/not-modified` })).toMatchObject({ status: 304, bytes: 0 });
  });

  it("refuses a GET of the same file before its body", async () => {
    await expect(call("http.request", { url: `${base}/large` })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });
});

describe("the text of a body", () => {
  it("has no byte order mark, so JSON with the mark parses", async () => {
    const url = `${base}/mark`;
    expect((await call<HttpJsonOutput>("http.json", { url })).data).toEqual({ a: "é" });
    expect((await call<HttpRequestOutput>("http.request", { url, responseType: "json" })).body).toEqual({ a: "é" });
    expect((await call<HttpRequestOutput>("http.request", { url })).body).toBe('{"a":"é"}');
    expect(await (await hostFetch(url)).json()).toEqual({ a: "é" });
  });

  it("keeps the mark in a body of bytes", async () => {
    const output = await call<HttpRequestOutput>("http.request", { url: `${base}/mark`, responseType: "bytes" });
    expect(Buffer.from(output.body as string, "base64").subarray(0, 3)).toEqual(MARK);
  });

  it("is decoded from each content encoding", async () => {
    for (const encoding of ["br", "deflate", "gzip"]) {
      expect((await call<HttpRequestOutput>("http.request", { url: `${base}/${encoding}` })).body).toBe(`text of ${encoding}`);
    }
  });
});

describe("a redirect", () => {
  it("goes to the path of a location with raw UTF-8 characters", async () => {
    const output = await call<HttpRequestOutput>("http.request", { url: `${base}/raw-location` });
    expect(output.url).toBe(`${base}/caf%C3%A9?q=n%C3%A9`);
    expect(asked.at(-1)).toBe("/caf%C3%A9?q=n%C3%A9");
  });

  // The method after the redirect, as `fetch` has it. Only a 303, and a 301 or 302 of a POST, change it
  it.each([
    [301, "POST", "GET"],
    [302, "POST", "GET"],
    [303, "POST", "GET"],
    [307, "POST", "POST"],
    [308, "POST", "POST"],
    [301, "PUT", "PUT"],
    [303, "PUT", "GET"],
    [303, "HEAD", "HEAD"],
  ])("with the status %i continues a %s as a %s", async (status, method, next) => {
    const body = method === "HEAD" ? undefined : "text";
    const output = await call<HttpRequestOutput>("http.request", { url: `${base}/moved/${status}`, method, body });
    expect(output.url).toBe(`${base}/here`);
    expect(last).toEqual({ method: next, body: next === "GET" || next === "HEAD" ? "" : "text" });
  });

  it("gives a URL without the fragment", async () => {
    expect((await call<HttpRequestOutput>("http.request", { url: `${base}/here#part` })).url).toBe(`${base}/here`);
  });
});

describe("the limits of a body", () => {
  it("permit a body of exactly the limit, and not one byte more", async () => {
    const registry = registryOf({ maxRequestBytes: 4, maxResponseBytes: 5 });
    expect((await call<HttpRequestOutput>("http.request", { url: `${base}/four`, method: "POST", body: "1234" }, registry)).body).toBe("/four");
    await expect(call("http.request", { url: `${base}/four`, method: "POST", body: "12345" }, registry)).rejects.toMatchObject({ code: "REQUEST_TOO_LARGE" });
    await expect(call("http.request", { url: `${base}/fives` }, registry)).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });
});

describe("one long event", () => {
  it("costs one scan of its characters, for each size of the chunks", async () => {
    const size = 64 * 1024;
    const chunks = async function* (): AsyncGenerator<string> {
      yield "data: ";
      for (let sent = 0; sent < size; sent += 64) yield "x".repeat(64);
      yield "\n\n";
    };
    // A count and no spy: a spy keeps each of its calls, and a quadratic scan has millions
    const read = Object.getOwnPropertyDescriptor(String.prototype, "charCodeAt")!;
    let reads = 0;
    Object.defineProperty(String.prototype, "charCodeAt", {
      ...read,
      value(this: string, index: number) {
        reads++;
        return (read.value as (index: number) => number).call(this, index);
      },
    });
    const events = [];
    try {
      for await (const event of sseEvents(chunks(), 2 * size)) events.push(event.data.length);
    } finally {
      Object.defineProperty(String.prototype, "charCodeAt", read);
    }
    expect(events).toEqual([size]);
    // A scan of the whole pending line for each chunk reads each character about 500 times
    expect(reads).toBeLessThan(2 * size);
  });
});

describe("the maximum of one line and one event", () => {
  it("is the limit of the module, also when the input asks for more", async () => {
    await expect(read("http.ndjson", { url: `${base}/line`, maxLineBytes: 1e12 }, { maxItemBytes: 100 })).rejects.toMatchObject({ code: "LINE_TOO_LARGE" });
    await expect(read("http.sse", { url: `${base}/event`, maxEventBytes: 1e12 }, { maxItemBytes: 100 })).rejects.toMatchObject({ code: "EVENT_TOO_LARGE" });
  });

  it("is the value of the input when it is smaller", async () => {
    await expect(read("http.ndjson", { url: `${base}/line`, maxLineBytes: 50 }, { maxItemBytes: 1000 })).rejects.toThrow("more than 50 bytes");
    expect(await read("http.sse", { url: `${base}/event`, maxEventBytes: 300 }, { maxItemBytes: 1000 })).toHaveLength(1);
  });

  it("is 10 MiB without an option", async () => {
    const more = { url: `${base}/line`, maxLineBytes: 1e12 };
    expect(await read("http.ndjson", more)).toHaveLength(1);
    const large = createServer((_req, res) => {
      res.on("error", () => undefined);
      res.end("x".repeat(11 * 1024 * 1024));
    });
    await new Promise<void>((resolve) => large.listen(0, "127.0.0.1", resolve));
    try {
      const url = `http://127.0.0.1:${(large.address() as AddressInfo).port}/`;
      await expect(read("http.ndjson", { ...more, url })).rejects.toThrow(`more than ${10 * 1024 * 1024} bytes`);
    } finally {
      large.closeAllConnections();
      await new Promise<void>((resolve) => large.close(() => resolve()));
    }
  });
});
