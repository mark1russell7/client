/** The rules of one exchange: the URL and the headers of the request, the content encodings, the redirects and the errors. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type IncomingMessage, type RequestListener, type Server } from "node:http";
import { createServer as createTcpServer, Socket, type AddressInfo } from "node:net";
import { brotliCompressSync, deflateRawSync, deflateSync, gzipSync } from "node:zlib";
import { httpSettings } from "./module.js";
import { httpJson, httpNdjson, httpRequest, httpSse } from "./procedures/http/index.js";
import type { HttpRequestInput } from "./types.js";

/** One request that the server got. */
interface Seen {
  readonly url: string;
  readonly method: string;
  readonly headers: IncomingMessage["headers"];
  readonly body: string;
}

/** The names of the tests resolve to this computer: two names are two origins. */
const settings = httpSettings({ allow: ["127.0.0.1", "first.test", "other.test"], resolve: async () => [{ address: "127.0.0.1", family: 4 }] });

let server: Server;
let port: number;
let answer: RequestListener = (_request, response) => response.end("ok");
let seen: Seen[] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      seen.push({ url: String(request.url), method: String(request.method), headers: request.headers, body: Buffer.concat(chunks).toString("utf8") });
      answer(request, response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  return new Promise<void>((resolve) => server.close(() => resolve()));
});

/** This function sets the answer of the server, and forgets the requests before it. */
function serve(listener: RequestListener): void {
  answer = listener;
  seen = [];
}

const ok: RequestListener = (_request, response) => void response.end("ok");
const send = (path: string, input: Partial<HttpRequestInput> = {}) => httpRequest({ url: `http://127.0.0.1:${port}${path}`, ...input }, {}, settings);
const errorOf = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => undefined, (error: unknown) => error);

describe("the URL of a request", () => {
  it("keeps the bytes of the query of the URL when the input adds parameters", async () => {
    serve(ok);
    await send("/a?sig=a%20b%2fc*d~e&empty", { query: { more: "x y" } });
    await send("/a?", { query: { more: 1 } });
    await send("/a?open&", { query: { more: [true, false] } });
    await send("/a", { query: { more: "é" } });
    expect(seen.map((request) => request.url)).toEqual(["/a?sig=a%20b%2fc*d~e&empty&more=x+y", "/a?more=1", "/a?open&more=true&more=false", "/a?more=%C3%A9"]);
  });

  it("sends the user part of the URL as Basic, also with a percent sign that starts no code", async () => {
    serve(ok);
    await httpRequest({ url: `http://us%C3%A9r:50%zz%@127.0.0.1:${port}/` }, {}, settings);
    const sent = Buffer.from(String(seen[0]!.headers.authorization).replace("Basic ", ""), "base64").toString("utf8");
    expect(sent).toBe("usér:50%zz%");
  });
});

describe("the headers of a request", () => {
  it("sets the framing of the body itself, and ignores the framing headers of the input", async () => {
    serve(ok);
    const headers = { "Content-Length": "2", "Transfer-Encoding": "chunked", Connection: "x-kept", TE: "trailers", "X-Kept": "1" };
    await send("/", { method: "POST", body: "a longer body", headers });
    await send("/", { headers });
    expect(seen.map((request) => request.body)).toEqual(["a longer body", ""]);
    expect(seen[0]!.headers["content-length"]).toBe("13");
    for (const request of seen) {
      expect(request.headers["transfer-encoding"]).toBeUndefined();
      expect(request.headers["te"]).toBeUndefined();
      expect(request.headers["x-kept"]).toBe("1");
    }
  });

  it.each([
    ["a name with a space", { "bad name": "zq-private" }],
    ["a value with a line end", { authorization: "zq-private\r\nx-more: 1" }],
  ])("refuses %s with VALIDATION_ERROR before a connection, without the value", async (_name, headers) => {
    serve(ok);
    const error = await errorOf(send("/", { headers }));
    expect(error).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(String(error)).not.toContain("zq-private");
    expect(seen).toEqual([]);
  });

  it("refuses two bodies and the body of a GET with VALIDATION_ERROR in each procedure", async () => {
    const url = `http://127.0.0.1:${port}/`;
    for (const promise of [
      httpRequest({ url, method: "POST", body: "a", json: 1 }, {}, settings),
      httpRequest({ url, body: "a" }, {}, settings),
      httpJson({ url, method: "GET", json: 1 }, {}, settings),
      httpNdjson({ url, body: "a", json: 1 }, {}, settings),
      httpSse({ url, method: "GET", body: "a" }, {}, settings),
    ]) expect(await errorOf(promise)).toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("the content encoding of a response", () => {
  const TEXT = `{"text":"${"word ".repeat(400)}"}`;
  /** This function gives the body of a response with an encoding. */
  const encoded = (encoding: string, body: Buffer): void => serve((_request, response) => void response.writeHead(200, { "content-encoding": encoding }).end(body));

  it.each([
    ["gzip", gzipSync(TEXT)],
    ["x-gzip", gzipSync(TEXT)],
    ["br", brotliCompressSync(TEXT)],
    ["deflate", deflateSync(TEXT)],
    // Some servers send deflate without its zlib header, and browsers read it
    ["deflate", deflateRawSync(TEXT)],
    ["identity", Buffer.from(TEXT)],
    ["gzip, br", brotliCompressSync(gzipSync(TEXT))],
    ["GZIP , identity", gzipSync(TEXT)],
  ])("decodes %s, and counts the decoded bytes for the limit", async (encoding, body) => {
    encoded(encoding, body);
    expect(await send("/")).toMatchObject({ body: TEXT, bytes: TEXT.length });
    expect(seen[0]!.headers["accept-encoding"]).toBe("gzip, deflate, br");
    // The compressed body is smaller than this limit
    expect(await errorOf(send("/", { maxResponseBytes: TEXT.length - 1 }))).toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });

  it("gives an empty body for an encoding without one byte of the body", async () => {
    for (const encoding of ["gzip", "deflate", "br"]) {
      encoded(encoding, Buffer.alloc(0));
      expect(await send("/"), encoding).toMatchObject({ status: 200, body: "", bytes: 0 });
    }
  });

  it("refuses an encoding that it cannot decode with BAD_ENCODING, and gives its raw bytes as bytes", async () => {
    encoded("zstd", Buffer.from([1, 2, 255]));
    const url = `http://127.0.0.1:${port}/`;
    for (const promise of [send("/"), send("/", { responseType: "json" }), httpJson({ url }, {}, settings), httpNdjson({ url }, {}, settings)]) {
      expect(await errorOf(promise)).toMatchObject({ name: "HttpError", code: "BAD_ENCODING", message: expect.stringContaining("zstd") });
    }
    expect(await send("/", { responseType: "bytes" })).toMatchObject({ body: Buffer.from([1, 2, 255]).toString("base64") });
  });

  it("gives the status of a failure and not its encoded bytes", async () => {
    serve((_request, response) => void response.writeHead(500, { "content-encoding": "zstd" }).end("unreadable"));
    const url = `http://127.0.0.1:${port}/`;
    for (const promise of [httpJson({ url }, {}, settings), httpSse({ url }, {}, settings)]) {
      const error = await errorOf(promise);
      expect(error).toMatchObject({ code: "HTTP_STATUS", status: 500 });
      expect(String(error)).not.toContain("unreadable");
    }
  });
});

describe("a redirect to another origin", () => {
  it("does not send the host header of the input to the other origin", async () => {
    serve((request, response) => {
      if (request.url === "/go") response.writeHead(307, { location: `http://other.test:${port}/end` });
      response.end("ok");
    });
    await httpRequest({ url: `http://first.test:${port}/go`, headers: { host: "virtual.test" } }, {}, settings);
    expect(seen.map((request) => request.headers.host)).toEqual(["virtual.test", `other.test:${port}`]);
  });

  it("does not use or show the user part of a location", async () => {
    serve((request, response) => {
      if (request.url === "/go") response.writeHead(302, { location: `http://user:zq-private@other.test:${port}/end` });
      response.end("ok");
    });
    const output = await httpRequest({ url: `http://first.test:${port}/go` }, {}, settings);
    expect(output.url).toBe(`http://other.test:${port}/end`);
    expect(seen[1]!.headers.authorization).toBeUndefined();
  });
});

describe("the retry-after of a status error", () => {
  it.each([["a count of seconds", "7", 7000], ["an HTTP date in the past", "Wed, 21 Oct 2015 07:28:00 GMT", 0], ["another text", "soon", undefined]])(
    "gives %s as retryAfterMs, in each procedure that fails for a status",
    async (_name, value, expected) => {
      serve((_request, response) => void response.writeHead(429, { "retry-after": value }).end("slow down"));
      const url = `http://127.0.0.1:${port}/`;
      for (const promise of [httpJson({ url }, {}, settings), httpNdjson({ url }, {}, settings), httpSse({ url }, {}, settings)]) {
        const error = (await errorOf(promise)) as { code: string; retryAfterMs?: number };
        expect(error.code).toBe("HTTP_STATUS");
        expect(error.retryAfterMs).toBe(expected);
      }
    },
  );

  it("gives the time until an HTTP date", async () => {
    serve((_request, response) => void response.writeHead(503, { "retry-after": new Date(Date.now() + 60_000).toUTCString() }).end());
    const error = (await errorOf(httpJson({ url: `http://127.0.0.1:${port}/` }, {}, settings))) as { retryAfterMs: number };
    expect(error.retryAfterMs).toBeGreaterThan(50_000);
    expect(error.retryAfterMs).toBeLessThanOrEqual(60_000);
  });
});

describe("the connection of a request", () => {
  it("starts the keep-alive probes of the socket in each procedure", async () => {
    serve((_request, response) => void response.writeHead(200, { "content-type": "text/event-stream" }).end("null"));
    const url = `http://127.0.0.1:${port}/`;
    const probes: unknown[][] = [];
    const original = Socket.prototype.setKeepAlive;
    Socket.prototype.setKeepAlive = function (this: Socket, ...args) {
      probes.push(args);
      return original.apply(this, args);
    };
    try {
      await httpRequest({ url }, {}, settings);
      await httpJson({ url }, {}, settings);
      for (const items of [await httpNdjson({ url }, {}, settings), await httpSse({ url }, {}, settings)]) for await (const item of items) void item;
    } finally {
      Socket.prototype.setKeepAlive = original;
    }
    expect(probes).toEqual(Array.from({ length: 4 }, () => [true, 30_000]));
  });
});

describe("a stream that the reader does not start", () => {
  it.each(["ndjson", "sse"] as const)("http.%s closes the connection at return(), also before the first item", async (kind) => {
    let gone = (): void => undefined;
    const closed = new Promise<void>((resolve) => (gone = resolve));
    serve((_request, response) => {
      response.once("close", gone);
      response.writeHead(200, { "content-type": "text/event-stream" }).write("1\n");
    });
    const url = `http://127.0.0.1:${port}/`;
    const items = await (kind === "sse" ? httpSse({ url }, {}, settings) : httpNdjson({ url }, {}, settings));
    await items.return(undefined);
    await closed;
  });
});

describe("a connection that fails in the middle of a body", () => {
  it.each(["request", "json", "ndjson", "sse"] as const)("gives HttpError CONNECTION with its cause in http.%s", async (kind) => {
    const broken = createTcpServer((socket) => {
      socket.on("error", () => undefined);
      socket.once("data", () => {
        socket.write("HTTP/1.1 200 OK\r\ncontent-type: text/event-stream\r\ncontent-length: 1000\r\n\r\n\n\n", () => setTimeout(() => socket.resetAndDestroy(), 20));
      });
    });
    await new Promise<void>((resolve) => broken.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(broken.address() as AddressInfo).port}/`;
    const read = async (): Promise<void> => {
      if (kind === "request") await httpRequest({ url }, {}, settings);
      else if (kind === "json") await httpJson({ url }, {}, settings);
      else if (kind === "sse") for await (const item of await httpSse({ url }, {}, settings)) void item;
      else for await (const item of await httpNdjson({ url }, {}, settings)) void item;
    };
    const error = await errorOf(read());
    await new Promise<void>((resolve) => broken.close(() => resolve()));
    expect(error).toMatchObject({ name: "HttpError", code: "CONNECTION", status: 200, cause: expect.any(Error) });
  });
});
