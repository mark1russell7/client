/**
 * The compression of the JSON answers of `procedureHandler`: the choice of a coding from
 * `Accept-Encoding`, the compressed body, and the answers that go as they are (a small body, an
 * NDJSON stream, the option off and the JSON of the Express shim), the compressor of another
 * runtime, and the histogram of the compression ratio.
 */

import { describe, it, expect, afterEach } from "vitest";
import { createServer, request, type IncomingHttpHeaders, type IncomingMessage, type Server as HttpServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { brotliDecompressSync, gunzipSync, gzip } from "node:zlib";
import express from "express";
import fc from "fast-check";
import * as z from "zod";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure } from "../../../procedures/define.js";
import { createRegistry } from "../../../procedures/module.js";
import { ProcedureServer } from "../../../server/procedure-server.js";
import { pathToMethod } from "../../../server/method.js";
import { Client } from "../../../client/client.js";
import { HttpTransport } from "../client/transport.js";
import { procedureHandler as portableHandler, type NodeProcedureHandler, type ProcedureHandlerOptions } from "./handler.js";
import { procedureHandler } from "./node-handler.js";
import { HttpServerTransport } from "./transport.js";
import {
  COMPRESSION_RATIO_METRIC,
  CONTENT_CODING_ATTRIBUTE,
  compressionPolicyOf,
  contentCodingOf,
  type Compressor,
  type ContentCoding,
} from "./compression.js";
import { zlibCompressor } from "./zlib-compressor.js";

const read = { reads: [], writes: [] };

/** A list of `count` rows: about 60 bytes of JSON for each row. */
function rows(count: number): Array<{ id: number; name: string; tags: string[] }> {
  return Array.from({ length: count }, (_, id) => ({ id, name: `row number ${id}`, tags: ["alpha", "beta"] }));
}

function registry() {
  return createRegistry({
    name: "big",
    procedures: [
      createProcedure()
        .path(["big", "rows"])
        .input(z.object({ count: z.number() }))
        .output(z.unknown())
        .meta({ effects: read })
        .handler(async (input) => rows(input.count))
        .build(),
      createProcedure()
        .path(["big", "stream"])
        .input(z.object({ count: z.number() }))
        .output(z.unknown())
        .meta({ effects: read })
        .handler(async function* (input: { count: number }) {
          yield rows(input.count);
          yield rows(input.count);
        } as never)
        .build(),
    ],
  });
}

let cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  cleanups = [];
});

async function listen(http: HttpServer): Promise<number> {
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  cleanups.push(async () => {
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
  return (http.address() as AddressInfo).port;
}

function procedureServer(): ProcedureServer {
  const server = new ProcedureServer({ registry: registry() });
  server.registerFromRegistry();
  return server;
}

/** A raw node:http server with the procedures at /api: by default, the handler of the Node entry. */
async function startApp(
  options: ProcedureHandlerOptions = {},
  make: (server: ProcedureServer, options: ProcedureHandlerOptions) => NodeProcedureHandler = procedureHandler
): Promise<number> {
  const handler = make(procedureServer(), options);
  cleanups.push(() => handler.close());
  return listen(createServer((req: IncomingMessage, res: ServerResponse) => void handler(req, res)));
}

/** A raw request, and the raw bytes of its response: node:http does not decode a coding. */
function send(port: number, path: string, headers: Record<string, string>, body: string): Promise<{ status: number; headers: IncomingHttpHeaders; bytes: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method: "POST", path, headers: { "content-type": "application/json", ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, bytes: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

/** The JSON of a raw body in the coding of its response. */
function decoded(response: { headers: IncomingHttpHeaders; bytes: Buffer }): unknown {
  const coding = response.headers["content-encoding"];
  const plain = coding === "br" ? brotliDecompressSync(response.bytes) : coding === "gzip" ? gunzipSync(response.bytes) : response.bytes;
  return JSON.parse(plain.toString("utf8"));
}

const varies = (headers: IncomingHttpHeaders): boolean =>
  String(headers.vary ?? "")
    .toLowerCase()
    .split(",")
    .map((field) => field.trim())
    .includes("accept-encoding");

describe("contentCodingOf: the coding of an answer from Accept-Encoding", () => {
  it.each<[string | string[] | undefined, ContentCoding | null]>([
    ["gzip, deflate, br", "br"],
    ["br;q=0, gzip", "gzip"],
    ["gzip;q=1, br;q=0.5", "gzip"],
    ["br;q=0.5, gzip;q=0.5", "br"],
    ["*", "br"],
    ["*;q=0, gzip", "gzip"],
    ["gzip, *;q=0", "gzip"],
    [" BR ; Q = 0.8 , gzip;q=0.7", "br"],
    ["x-gzip", "gzip"],
    [["br;q=0", "gzip"], "gzip"],
    ["br;q=0.000, gzip;q=0", null],
    // A q value that is not valid refuses its coding
    ["br;q=2, gzip;q=0.1234", null],
    ["identity", null],
    ["deflate", null],
    ["", null],
    [undefined, null],
  ])("%j gives %j", (header, coding) => {
    expect(contentCodingOf(header)).toBe(coding);
  });

  it("chooses only from the codings of the server", () => {
    expect(contentCodingOf("br, gzip", ["gzip"])).toBe("gzip");
    expect(contentCodingOf("br", ["gzip"])).toBeNull();
    expect(contentCodingOf("br;q=0.5, gzip", ["br", "gzip"])).toBe("gzip");
  });

  it("agrees with a model of the q values for each header (property)", () => {
    const name = fc.constantFrom("br", "gzip", "x-gzip", "*", "identity", "deflate");
    const weight = fc.option(fc.integer({ min: 0, max: 1000 }), { nil: undefined });
    const entries = fc.array(fc.record({ name, weight }), { maxLength: 6 });
    fc.assert(
      fc.property(entries, fc.constantFrom<ContentCoding[]>(["br", "gzip"], ["gzip", "br"], ["gzip"]), (list, codings) => {
        const header = list.map(({ name: coding, weight: w }) => (w === undefined ? coding : `${coding};q=${(w / 1000).toFixed(3)}`)).join(", ");
        const qOf = (coding: string): number | undefined => {
          const named = list.filter((entry) => (entry.name === "x-gzip" ? "gzip" : entry.name) === coding).map((entry) => (entry.weight ?? 1000) / 1000);
          return named.length > 0 ? Math.max(...named) : undefined;
        };
        const effective = (coding: ContentCoding): number => qOf(coding) ?? qOf("*") ?? 0;
        const best = Math.max(0, ...codings.map(effective));
        const expected = best > 0 ? (codings.find((coding) => effective(coding) === best) ?? null) : null;
        expect(contentCodingOf(header, codings)).toBe(expected);
      }),
      { numRuns: 300, seed: seedOf("compression: contentCodingOf") }
    );
  });
});

describe("zlibCompressor: the codings of a body on Node", () => {
  it("gives back the same bytes after the decompression, for each JSON value (property)", async () => {
    const compressor = zlibCompressor();
    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), fc.constantFrom<ContentCoding>("br", "gzip"), async (value, coding) => {
        const raw = Buffer.from(JSON.stringify(value), "utf8");
        const packed = await compressor.compress(raw, coding);
        const back = coding === "br" ? brotliDecompressSync(packed) : gunzipSync(packed);
        expect(back.equals(raw)).toBe(true);
      }),
      { numRuns: 60, seed: seedOf("compression: zlibCompressor") }
    );
  });

  it("compresses a body of 4 MB off the event loop: a callback of the loop runs first", async () => {
    const raw = Buffer.from(JSON.stringify(rows(70_000)), "utf8");
    expect(raw.length).toBeGreaterThan(4_000_000);
    const order: string[] = [];
    const done = zlibCompressor().compress(raw, "br").then((packed) => {
      order.push("compressed");
      return packed;
    });
    setImmediate(() => order.push("loop"));
    const packed = await done;
    expect(order).toEqual(["loop", "compressed"]);
    expect(packed.byteLength).toBeLessThan(raw.length / 5);
  });

  it("refuses an option that is not valid at once", () => {
    const zlib = zlibCompressor();
    expect(() => zlibCompressor({ brotliQuality: 12 })).toThrow(RangeError);
    expect(() => zlibCompressor({ gzipLevel: 0 })).toThrow(RangeError);
    expect(() => compressionPolicyOf({ minBytes: -1 }, zlib)).toThrow(RangeError);
    expect(() => compressionPolicyOf({ codings: [] }, zlib)).toThrow(RangeError);
    expect(() => compressionPolicyOf({ codings: ["deflate" as ContentCoding] }, zlib)).toThrow(RangeError);
    // A coding that the compressor cannot make
    expect(() => compressionPolicyOf({ codings: ["br"], compressor: { codings: ["gzip"], compress: async (body) => body } })).toThrow(RangeError);
    expect(() => procedureHandler(procedureServer(), { compression: { minBytes: Number.NaN } })).toThrow(RangeError);
    expect(compressionPolicyOf(false, zlib)).toBeUndefined();
    expect(compressionPolicyOf(undefined, zlib)).toEqual({ minBytes: 1024, codings: ["br", "gzip"], compressor: zlib });
    // With no compressor, the default is off, and an explicit option is an error
    expect(compressionPolicyOf(undefined)).toBeUndefined();
    expect(() => compressionPolicyOf(true)).toThrow(TypeError);
    expect(() => portableHandler(procedureServer(), { compression: { minBytes: 0 } })).toThrow(TypeError);
  });
});

describe("procedureHandler: the compression of the JSON answers", () => {
  const BIG = '{"count":500}';
  const expected = rows(500);

  it("sends a large JSON answer with br: the body decodes to the same JSON, with its length and Vary", async () => {
    const port = await startApp();
    const response = await send(port, "/api/big/rows", { "accept-encoding": "gzip, deflate, br" }, BIG);
    expect(response.status).toBe(200);
    expect(response.headers["content-encoding"]).toBe("br");
    expect(varies(response.headers)).toBe(true);
    expect(Number(response.headers["content-length"])).toBe(response.bytes.length);
    expect(response.bytes.length).toBeLessThan(JSON.stringify(expected).length / 4);
    expect(decoded(response)).toEqual(expected);
  });

  it("sends gzip when the request refuses br with q=0, and the plain body without Accept-Encoding", async () => {
    const port = await startApp();
    const gzip = await send(port, "/api/big/rows", { "accept-encoding": "br;q=0, gzip" }, BIG);
    expect(gzip.headers["content-encoding"]).toBe("gzip");
    expect(decoded(gzip)).toEqual(expected);

    const plain = await send(port, "/api/big/rows", {}, BIG);
    expect(plain.headers["content-encoding"]).toBeUndefined();
    // The answer varies by the coding of the request, so a cache keeps one answer for each
    expect(varies(plain.headers)).toBe(true);
    expect(Number(plain.headers["content-length"])).toBe(plain.bytes.length);
    expect(JSON.parse(plain.bytes.toString("utf8"))).toEqual(expected);
  });

  it("sends a small body and an NDJSON stream as they are", async () => {
    const port = await startApp();
    const small = await send(port, "/api/big/rows", { "accept-encoding": "br" }, '{"count":2}');
    expect(small.headers["content-encoding"]).toBeUndefined();
    expect(varies(small.headers)).toBe(false);
    expect(JSON.parse(small.bytes.toString("utf8"))).toEqual(rows(2));

    const ndjson = await send(port, "/api/big/stream", { "accept-encoding": "br", accept: "application/x-ndjson, application/json" }, BIG);
    expect(ndjson.headers["content-type"]).toBe("application/x-ndjson");
    expect(ndjson.headers["content-encoding"]).toBeUndefined();
    const lines = ndjson.bytes.toString("utf8").trim().split("\n").map((line) => JSON.parse(line) as { type: string });
    expect(lines.map((line) => line.type)).toEqual(["item", "item", "done"]);

    // The last item of a stream for a client without NDJSON is a JSON answer: it goes compressed
    const sponge = await send(port, "/api/big/stream", { "accept-encoding": "br" }, BIG);
    expect(sponge.headers["content-encoding"]).toBe("br");
    expect(decoded(sponge)).toEqual(expected);
  });

  it("sends each answer as it is with compression: false, and obeys minBytes and codings", async () => {
    const off = await startApp({ compression: false });
    const plain = await send(off, "/api/big/rows", { "accept-encoding": "br, gzip" }, BIG);
    expect(plain.headers["content-encoding"]).toBeUndefined();
    expect(varies(plain.headers)).toBe(false);
    expect(JSON.parse(plain.bytes.toString("utf8"))).toEqual(expected);

    const tuned = await startApp({ compression: { minBytes: 0, codings: ["gzip"] } });
    const small = await send(tuned, "/api/big/rows", { "accept-encoding": "br, gzip" }, '{"count":1}');
    expect(small.headers["content-encoding"]).toBe("gzip");
    expect(decoded(small)).toEqual(rows(1));
  });

  it("gives the value to HttpTransport, whose fetch decodes the coding", async () => {
    const port = await startApp();
    const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api` }));
    expect(await client.call(pathToMethod(["big", "rows"]), { count: 500 })).toEqual(expected);
  });

  it("keeps the JSON answer of the Express shim: the framework owns the body", async () => {
    const app = express();
    const http = createServer(app);
    const transport = new HttpServerTransport(procedureServer(), { app, httpServer: http });
    await transport.start();
    cleanups.push(() => transport.stop());
    const port = await listen(http);
    const response = await send(port, "/api/big/rows", { "accept-encoding": "br, gzip" }, BIG);
    expect(response.status).toBe(200);
    expect(response.headers["content-encoding"]).toBeUndefined();
    expect(JSON.parse(response.bytes.toString("utf8"))).toEqual(expected);
  });
});

/** A compressor of another runtime: gzip only. */
const gzipOnly: Compressor = {
  codings: ["gzip"],
  compress: (body) => new Promise((resolve, reject) => gzip(body, (error, out) => (error ? reject(error) : resolve(out)))),
};

describe("the handler with no Node module: the compressor of its runtime", () => {
  const BIG = '{"count":500}';
  const expected = rows(500);

  it("sends each answer as it is with no compressor, and compresses with a given compressor", async () => {
    const bare = await startApp({}, portableHandler);
    const plain = await send(bare, "/api/big/rows", { "accept-encoding": "br, gzip" }, BIG);
    expect(plain.headers["content-encoding"]).toBeUndefined();
    expect(varies(plain.headers)).toBe(false);

    const given = await startApp({ compression: { compressor: gzipOnly } }, portableHandler);
    const packed = await send(given, "/api/big/rows", { "accept-encoding": "br, gzip" }, BIG);
    expect(packed.headers["content-encoding"]).toBe("gzip");
    expect(Number(packed.headers["content-length"])).toBe(packed.bytes.length);
    expect(decoded(packed)).toEqual(expected);
  });

  it("sends the plain body when the compressor fails or throws", async () => {
    const rejects: Compressor = { codings: ["br", "gzip"], compress: () => Promise.reject(new RangeError("no space")) };
    const throws: Compressor = {
      codings: ["br", "gzip"],
      compress: () => {
        throw new TypeError("broken");
      },
    };
    for (const compressor of [rejects, throws]) {
      const port = await startApp({ compression: { compressor } });
      const response = await send(port, "/api/big/rows", { "accept-encoding": "br" }, BIG);
      expect(response.status).toBe(200);
      expect(response.headers["content-encoding"]).toBeUndefined();
      expect(Number(response.headers["content-length"])).toBe(response.bytes.length);
      expect(JSON.parse(response.bytes.toString("utf8"))).toEqual(expected);
    }
  });
});

describe("the telemetry of the compression", () => {
  const BIG = '{"count":500}';

  it("records the ratio and the coding of each large JSON answer in a histogram", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    cleanups.push(async () => {
      unregister();
      await capture.shutdown();
    });
    const port = await startApp();
    await send(port, "/api/big/rows", { "accept-encoding": "br" }, BIG);
    await send(port, "/api/big/rows", { "accept-encoding": "gzip" }, BIG);
    await send(port, "/api/big/rows", {}, BIG);
    // A small body gets no record: it is not a candidate for the compression
    await send(port, "/api/big/rows", { "accept-encoding": "br" }, '{"count":2}');
    const failing = await startApp({ compression: { compressor: { codings: ["br"], compress: () => Promise.reject(new RangeError("no space")) } } });
    await send(failing, "/api/big/rows", { "accept-encoding": "br" }, BIG);

    const { resourceMetrics } = await capture.metricReader.collect();
    const metric = resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics).find((entry) => entry.descriptor.name === COMPRESSION_RATIO_METRIC);
    expect(metric?.descriptor.unit).toBe("1");
    const points = (metric?.dataPoints ?? []).map((point) => {
      const value = point.value as { count: number; max?: number };
      return { attributes: point.attributes, count: value.count, max: value.max ?? Number.NaN };
    });
    const pointOf = (attributes: Record<string, string>) => points.find((point) => JSON.stringify(point.attributes) === JSON.stringify(attributes));
    const br = pointOf({ [CONTENT_CODING_ATTRIBUTE]: "br" });
    const gzip = pointOf({ [CONTENT_CODING_ATTRIBUTE]: "gzip" });
    expect(br?.count).toBe(1);
    expect(gzip?.count).toBe(1);
    // JSON of rows compresses to less than a quarter of its size
    expect(br!.max).toBeLessThan(0.25);
    expect(gzip!.max).toBeLessThan(0.25);
    expect(pointOf({ [CONTENT_CODING_ATTRIBUTE]: "identity" })).toMatchObject({ count: 1, max: 1 });
    expect(pointOf({ [CONTENT_CODING_ATTRIBUTE]: "identity", "error.type": "RangeError" })).toMatchObject({ count: 1, max: 1 });
    expect(points).toHaveLength(4);
  });
});
