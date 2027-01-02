/**
 * The answers of the files of the static face.
 *
 * - A folder with no slash at its end gets 301 to the address with the slash and its query. The address is
 *   relative, so it cannot name another host.
 * - `If-None-Match` takes a list, a weak tag and `*`. `Range` gives one part of a file, `If-Range` guards it.
 * - A file that changes during its send keeps its first size, or its connection closes.
 * - An index that is a link out of the root, or to a hidden file, gives 404.
 * - Each request is a span of the server in the trace of its caller. A file that the face cannot read gives
 *   500 without its path, a log line and a failed span.
 */

import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { createServer, request, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createRegistry, type Logger } from "@procedures/client";
import { contentTypeOf, createProcedureHost, staticFace, type StaticFaceOptions } from "./index.js";
import { hasTag, rangeOf, sendFile } from "./file-answer.js";

interface Got {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
}

const servers: Server[] = [];
const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
let folder: string;
let root: string;

beforeAll(() => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  folder = mkdtempSync(join(tmpdir(), "static-files-"));
  root = join(folder, "dist");
  mkdirSync(join(root, "docs"), { recursive: true });
  writeFileSync(join(root, "index.html"), "<title>app</title>");
  writeFileSync(join(root, "docs", "index.html"), "<p>docs</p>");
  writeFileSync(join(root, "digits.txt"), "0123456789");
  writeFileSync(join(root, "empty.txt"), "");
  writeFileSync(join(root, "model.usdz"), "model");
});

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  await capture.reset();
});

afterAll(async () => {
  await telemetry?.shutdown();
  rmSync(folder, { recursive: true, force: true });
});

/** This function starts a server with one listener function, and gives its port. */
async function listen(listener: RequestListener): Promise<number> {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return (server.address() as AddressInfo).port;
}

/** This function starts a static face on the handler of a host with no service, and gives its port. */
function faceOn(options: Partial<StaticFaceOptions> = {}, logger?: Logger): Promise<number> {
  const registry = createRegistry({ name: "static-files", procedures: [] });
  const host = createProcedureHost({ registry, faces: { page: staticFace({ root, ...options }) }, ...(logger ? { logger } : {}) });
  return listen((req, res) => {
    if (!host.handler(req, res)) res.writeHead(404).end("no face");
  });
}

/** This function sends a request with a raw path, and rejects when the answer breaks before its end. */
function get(port: number, path: string, headers: Record<string, string> = {}, method = "GET"): Promise<Got> {
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path, headers, method }, (res) => {
      let body = "";
      res.setEncoding("utf8").on("data", (chunk: string) => (body += chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body }));
      res.on("error", fail);
    });
    req.on("error", fail);
    req.end();
  });
}

describe("the folders of the static face", () => {
  it("sends a folder with no slash to the address with the slash, with its query", async () => {
    const port = await faceOn();
    const moved = await get(port, "/docs?q=1&r=/a");
    expect(moved.status).toBe(301);
    expect(moved.headers["location"]).toBe("./docs/?q=1&r=/a");
    expect(new URL(String(moved.headers["location"]), `http://host/docs`).pathname).toBe("/docs/");
    expect((await get(port, "/docs/?q=1")).body).toBe("<p>docs</p>");
  });

  it("sends the base path with no slash to the path with the slash", async () => {
    const port = await faceOn({ basePath: "/app" });
    expect((await get(port, "/app")).headers["location"]).toBe("./app/");
    expect((await get(port, "/app/")).body).toContain("app");
  });

  it("does not send the browser to another host for a path with two slashes", async () => {
    const moved = await get(await faceOn(), "//docs");
    expect(moved.status).toBe(301);
    expect(new URL(String(moved.headers["location"]), "http://host//docs").host).toBe("host");
  });

  it.skipIf(process.platform === "win32")("does not serve an index that is a link out of the root or to a hidden file", async () => {
    writeFileSync(join(folder, "secret.html"), "secret");
    writeFileSync(join(root, ".hidden.html"), "secret");
    for (const [name, target] of [["out", join(folder, "secret.html")], ["dot", join(root, ".hidden.html")]] as const) {
      mkdirSync(join(root, name), { recursive: true });
      symlinkSync(target, join(root, name, "index.html"));
    }
    const port = await faceOn({ fallback: false });
    for (const path of ["/out/", "/dot/", "/out", "/dot"]) {
      const got = await get(port, path);
      expect([path, got.status, got.body.includes("secret")]).toEqual([path, 404, false]);
    }
  });
});

describe("the tags and the ranges of the static face", () => {
  it("gives 304 for a list with the tag, for the weak form of the tag and for *", async () => {
    const port = await faceOn();
    const etag = String((await get(port, "/digits.txt")).headers["etag"]);
    for (const header of [etag, `"other", ${etag}`, `W/${etag}`, "*"]) expect((await get(port, "/digits.txt", { "If-None-Match": header })).status).toBe(304);
    expect((await get(port, "/digits.txt", { "If-None-Match": '"other", W/"another"' })).status).toBe(200);
    expect(hasTag('"a,b"', '"a,b"')).toBe(true);
    expect(hasTag(undefined, '"a"')).toBe(false);
  });

  it("gives one range of a file, and 416 for a range after its end", async () => {
    const port = await faceOn();
    const whole = await get(port, "/digits.txt");
    expect(whole.headers["accept-ranges"]).toBe("bytes");
    const part = await get(port, "/digits.txt", { Range: "bytes=2-4" });
    expect([part.status, part.body, part.headers["content-range"], part.headers["content-length"]]).toEqual([206, "234", "bytes 2-4/10", "3"]);
    expect((await get(port, "/digits.txt", { Range: "bytes=-3" })).body).toBe("789");
    const after = await get(port, "/digits.txt", { Range: "bytes=10-" });
    expect([after.status, after.headers["content-range"]]).toEqual([416, "bytes */10"]);
    // A part of an old version needs the whole file, and HEAD has no range
    expect((await get(port, "/digits.txt", { Range: "bytes=2-4", "If-Range": '"old"' })).body).toBe("0123456789");
    expect((await get(port, "/digits.txt", { Range: "bytes=2-4", "If-Range": String(whole.headers["etag"]) })).body).toBe("234");
    expect((await get(port, "/digits.txt", { Range: "bytes=2-4" }, "HEAD")).status).toBe(200);
  });

  it("reads the forms of the header Range", () => {
    expect(rangeOf("bytes=0-", 10)).toEqual({ start: 0, end: 9 });
    expect(rangeOf("bytes=5-500", 10)).toEqual({ start: 5, end: 9 });
    expect(rangeOf("bytes=-500", 10)).toEqual({ start: 0, end: 9 });
    expect(rangeOf("bytes=-0", 10)).toBe("unsatisfiable");
    for (const header of [undefined, "", "bytes=-", "bytes=4-2", "bytes=0-1,3-4", "items=0-1"]) expect(rangeOf(header, 10)).toBeUndefined();
  });

  it("sends an empty file with the length 0", async () => {
    const got = await get(await faceOn(), "/empty.txt");
    expect([got.status, got.body, got.headers["content-length"]]).toEqual([200, "", "0"]);
  });

  it("gives the types of the option, and the types of common files", async () => {
    const port = await faceOn({ types: { ".usdz": "model/vnd.usdz+zip", ".txt": "text/x-log" } });
    expect((await get(port, "/model.usdz")).headers["content-type"]).toBe("model/vnd.usdz+zip");
    expect((await get(port, "/digits.txt")).headers["content-type"]).toBe("text/x-log");
    expect(contentTypeOf("a.PDF")).toBe("application/pdf");
    expect(contentTypeOf("a.mp4")).toBe("video/mp4");
    expect(contentTypeOf("a.constructor")).toBe("application/octet-stream");
  });
});

describe("a file that changes during its send", () => {
  /** This function serves one file, and changes the file after the head has its size. */
  async function changed(name: string, change: (path: string) => void): Promise<Got> {
    const path = join(folder, name);
    writeFileSync(path, "x".repeat(300_000));
    let sent: Promise<unknown> = Promise.resolve();
    const port = await listen((req, res) => {
      const tagOf = (): string => {
        change(path);
        return '"t"';
      };
      sent = sendFile(req, res, path, { tagOf, headersOf: (ETag) => ({ ETag }) });
      sent.catch(() => undefined);
    });
    try {
      return await get(port, "/");
    } finally {
      await sent.catch(() => undefined);
    }
  }

  it("keeps the size of its head when the file becomes longer", async () => {
    const got = await changed("longer.txt", (path) => appendFileSync(path, "y".repeat(1000)));
    expect(got.headers["content-length"]).toBe("300000");
    expect(got.body).toBe("x".repeat(300_000));
  });

  it("breaks the answer when the file becomes shorter, and does not wait for more bytes", async () => {
    await expect(changed("shorter.txt", (path) => truncateSync(path, 100_000))).rejects.toThrow(/aborted|hang up/);
  }, 5000);
});

describe("the telemetry of the static face", () => {
  it("makes one span of the server for a request, in the trace of the caller, without the path in its name", async () => {
    const trace = "0af7651916cd43dd8448eb211c80319c";
    await get(await faceOn({ basePath: "/app" }), "/app/digits.txt?secret=1", { traceparent: `00-${trace}-b7ad6b7169203331-01` });
    // The span ends after the last byte of the answer
    const spans = await vi.waitFor(async () => {
      const ended = await capture.spans();
      expect(ended).toHaveLength(1);
      return ended;
    });
    expect(spans.map((span) => [span.name, span.kind, span.spanContext().traceId])).toEqual([["GET /app/*", SpanKind.SERVER, trace]]);
    expect(spans[0]!.attributes).toMatchObject({ "http.request.method": "GET", "http.route": "/app/*", "url.path": "/app/digits.txt" });
  });

  // The user root reads each file, so the test needs a file system with rights
  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("answers 500 without the path for a file that it cannot read, and logs the error", async () => {
    writeFileSync(join(root, "locked.txt"), "locked");
    chmodSync(join(root, "locked.txt"), 0o000);
    const lines: Array<[string, string, Record<string, unknown>]> = [];
    const logger: Logger = { log: (level, message, fields) => void lines.push([level, message, { ...fields }]) };
    const got = await get(await faceOn({}, logger), "/locked.txt");
    expect(got.status).toBe(500);
    expect(got.body).not.toContain(folder);
    expect(lines).toEqual([["error", "The static face cannot send a file", expect.objectContaining({ face: "page", path: "/locked.txt" })]]);
    expect((await capture.spans()).filter((span) => span.attributes["url.path"] === "/locked.txt").map((span) => span.status.code)).toEqual([SpanStatusCode.ERROR]);
  });
});
