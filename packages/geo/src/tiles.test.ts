import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { InvocationError } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { createGeoPace } from "./polite.js";
import { isTileBody } from "./tile-body.js";
import { cachedTile, isTile, OSM_TILES, tileUrl, type FetchBytes } from "./tiles.js";

let dir: string | undefined;

afterEach(async () => {
  if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = 1_000_000;
  return createGeoPace({ now: () => time, sleep: async (ms) => void (time += ms) });
}

interface Asked {
  readonly url: string;
  readonly agent: string | undefined;
  readonly at: number;
}

/** A tile server that answers with `body`, the requests that it got, and the largest number of requests at one time. */
const server = (body: Uint8Array, status = 200, headers: Record<string, string> = {}, pace: Pace = testPace()) => {
  const asked: Asked[] = [];
  const state = { now: 0, most: 0 };
  const fetch: FetchBytes = async (url, init) => {
    asked.push({ url, agent: init.headers["user-agent"], at: pace.now() });
    state.now += 1;
    state.most = Math.max(state.most, state.now);
    await new Promise((resolve) => setImmediate(resolve));
    state.now -= 1;
    return { ok: status >= 200 && status < 300, status, headers, arrayBuffer: async () => body.slice().buffer };
  };
  return { fetch, asked, state, pace };
};

const agent = "geo-test/1.0 (a test)";
const tile = { z: 2, x: 1, y: 1 };

/** The files of the folder of the test, with no folder of a source. */
const keptFiles = async (): Promise<string[]> => {
  const entries = await readdir(dir ?? "", { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
};

describe("isTile and tileUrl", () => {
  it("accepts the tiles of a zoom level and refuses the others", () => {
    expect(isTile({ z: 0, x: 0, y: 0 })).toBe(true);
    expect(isTile({ z: 3, x: 7, y: 7 })).toBe(true);
    expect(isTile({ z: 19, x: 524_287, y: 0 })).toBe(true);
    expect(isTile({ z: 3, x: 8, y: 0 })).toBe(false);
    expect(isTile({ z: 3, x: 0, y: -1 })).toBe(false);
    expect(isTile({ z: 20, x: 0, y: 0 })).toBe(false);
    expect(isTile({ z: 20, x: 0, y: 0 }, 22)).toBe(true);
    expect(isTile({ z: 2.5, x: 0, y: 0 })).toBe(false);
    expect(isTile({ z: 1, x: Number.NaN, y: 0 })).toBe(false);
  });

  it("fills the address of a tile", () => {
    expect(tileUrl(OSM_TILES, { z: 12, x: 1205, y: 1539 })).toBe("https://tile.openstreetmap.org/12/1205/1539.png");
  });
});

describe("cachedTile", () => {
  it("gets a tile one time with the User-Agent, keeps it, and gives the kept file after that", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const { fetch, asked, pace } = server(PNG);
    const options = { dir, userAgent: agent, fetch, pace };
    expect(await cachedTile({ z: 5, x: 9, y: 11 }, options)).toEqual(PNG);
    expect(await cachedTile({ z: 5, x: 9, y: 11 }, options)).toEqual(PNG);
    expect(asked).toMatchObject([{ url: "https://tile.openstreetmap.org/5/9/11.png", agent }]);
    const files = await keptFiles();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/[\\/]tile\.openstreetmap\.org-[0-9a-f]{16}[\\/]5[\\/]9[\\/]11\.png$/);
    expect(new Uint8Array(await readFile(files[0] ?? ""))).toEqual(PNG);
  });

  it("uses the source and the extension of its options", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const { fetch, asked, pace } = server(JPEG);
    await cachedTile({ z: 1, x: 1, y: 0 }, { dir, userAgent: agent, source: "https://tiles.example.com/{z}/{x}/{y}.jpg", extension: "jpg", fetch, pace });
    expect(asked[0]?.url).toBe("https://tiles.example.com/1/1/0.jpg");
    expect((await keptFiles())[0]).toMatch(/0\.jpg$/);
  });

  it("keeps the tiles of each source apart, and shows no key of an address in a path or an error", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const first = server(PNG);
    const second = server(JPEG);
    const street = "https://tiles.example.com/{z}/{x}/{y}.png?style=street&key=secret-key";
    const night = "https://tiles.example.com/{z}/{x}/{y}.png?style=night&key=secret-key";
    expect(await cachedTile(tile, { dir, userAgent: agent, source: street, ...first })).toEqual(PNG);
    expect(await cachedTile(tile, { dir, userAgent: agent, source: night, ...second })).toEqual(JPEG);
    expect(await cachedTile(tile, { dir, userAgent: agent, ...second })).toEqual(JPEG);
    expect(await cachedTile(tile, { dir, userAgent: agent, source: street, ...second })).toEqual(PNG);
    expect(second.asked).toHaveLength(2);
    expect((await keptFiles()).join("\n")).not.toContain("secret-key");
    const request = cachedTile({ z: 2, x: 0, y: 0 }, { dir, userAgent: agent, source: street, ...server(PNG, 500) });
    await expect(request).rejects.toThrow("HTTP 500 for https://tiles.example.com/2/0/0.png");
    await expect(request).rejects.not.toThrow(/secret-key/);
  });

  it("sends the tiles of a view one after the other, with a rest between two requests", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const { fetch, asked, state, pace } = server(PNG);
    const folder = dir;
    await Promise.all([0, 1, 2, 3].map((x) => cachedTile({ z: 2, x, y: 0 }, { dir: folder, userAgent: agent, fetch, pace })));
    expect(asked).toHaveLength(4);
    expect(state.most).toBe(1);
    for (let at = 1; at < asked.length; at += 1) expect((asked[at]?.at ?? 0) - (asked[at - 1]?.at ?? 0)).toBeGreaterThanOrEqual(1_000);
  });

  it("waits for the Retry-After of a 429, and sends no request after a 403", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const busy = server(PNG, 429, { "retry-after": "120" });
    await expect(cachedTile(tile, { dir, userAgent: agent, fetch: busy.fetch, pace: busy.pace })).rejects.toThrow(/HTTP 429/);
    const good = server(PNG, 200, {}, busy.pace);
    const before = busy.asked[0]?.at ?? 0;
    await cachedTile(tile, { dir, userAgent: agent, fetch: good.fetch, pace: busy.pace });
    expect((good.asked[0]?.at ?? 0) - before).toBeGreaterThanOrEqual(120_000);

    const closed = server(PNG, 403);
    const options = { dir, userAgent: agent, fetch: closed.fetch, pace: closed.pace };
    await expect(cachedTile({ z: 3, x: 0, y: 0 }, options)).rejects.toThrow(/HTTP 403/);
    await expect(cachedTile({ z: 3, x: 1, y: 0 }, options)).rejects.toThrow(/did not start/);
    expect(closed.asked).toHaveLength(1);
  });

  it("keeps nothing after an HTTP error or a body that is too large", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    await expect(cachedTile(tile, { dir, userAgent: agent, ...server(PNG, 429) })).rejects.toThrow(/HTTP 429/);
    await expect(cachedTile(tile, { dir, userAgent: agent, maxBytes: 4, ...server(PNG) })).rejects.toThrow(/more than a tile/);
    expect(await readdir(dir)).toEqual([]);
  });

  it("keeps no empty body and no page of a login, and asks again after that", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const login = bytesOf("<!doctype html><title>Log in</title>");
    await expect(cachedTile(tile, { dir, userAgent: agent, ...server(new Uint8Array()) })).rejects.toThrow(/is empty/);
    await expect(cachedTile(tile, { dir, userAgent: agent, ...server(login, 200, { "content-type": "text/html" }) })).rejects.toThrow(/not a tile \(text\/html\)/);
    await expect(cachedTile(tile, { dir, userAgent: agent, ...server(login, 200, { "content-type": "image/png" }) })).rejects.toThrow(/not a tile/);
    expect(await readdir(dir)).toEqual([]);
    expect(await cachedTile(tile, { dir, userAgent: agent, ...server(PNG) })).toEqual(PNG);
  });

  it("reports a request that fails, and refuses a tile that does not exist", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const down: FetchBytes = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(cachedTile(tile, { dir, userAgent: agent, fetch: down, pace: testPace() })).rejects.toThrow(/did not answer.*the request failed/);
    await expect(cachedTile({ z: 2, x: 4, y: 0 }, { dir, userAgent: agent, fetch: down })).rejects.toThrow(RangeError);
    await expect(cachedTile(tile, { dir, userAgent: agent, source: "tiles/{z}/{x}/{y}.png", fetch: down })).rejects.toThrow(/not a URL/);
  });

  it("gives the reason of a signal that stops the request, and the refusal of a host policy", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const reason = new Error("the view is closed");
    await expect(cachedTile(tile, { dir, userAgent: agent, signal: AbortSignal.abort(reason), ...server(PNG) })).rejects.toBe(reason);
    const closed = server(PNG);
    const fetch: FetchBytes = Object.assign(closed.fetch, {
      check: async () => {
        throw new InvocationError("FORBIDDEN", "the host is not allowed", ["http", "request"], "host-not-allowed");
      },
    });
    await expect(cachedTile(tile, { dir, userAgent: agent, fetch, pace: closed.pace })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(closed.asked).toHaveLength(0);
  });
});

describe("isTileBody", () => {
  it("knows an image by its first bytes, with each content type", () => {
    const webp = bytesOf("RIFF1234WEBPVP8 ");
    const avif = bytesOf("1234ftypavif");
    for (const body of [PNG, JPEG, bytesOf("GIF89a"), webp, avif]) expect(isTileBody(body, "application/octet-stream", "png")).toBe(true);
    expect(isTileBody(bytesOf("RIFF1234WAVEfmt "), undefined, "png")).toBe(false);
  });

  it("uses the content type for the other formats, and refuses a page of HTML", () => {
    expect(isTileBody(new Uint8Array([1, 2]), "image/tiff", "tif")).toBe(true);
    expect(isTileBody(new Uint8Array([1, 2]), undefined, "png")).toBe(false);
    expect(isTileBody(bytesOf("<svg/>"), "image/svg+xml; charset=utf-8", "svg")).toBe(true);
    expect(isTileBody(bytesOf("\ufeff \n<html>"), "image/png", "png")).toBe(false);
  });

  it("accepts a vector tile with the extension of one, and no text", () => {
    const vector = new Uint8Array([0x1a, 0x10, 0x0a]);
    expect(isTileBody(vector, "application/x-protobuf", "mvt")).toBe(true);
    expect(isTileBody(vector, undefined, "PBF")).toBe(true);
    expect(isTileBody(vector, "application/x-protobuf", "png")).toBe(false);
    expect(isTileBody(bytesOf("<html>"), undefined, "pbf")).toBe(false);
    expect(isTileBody(bytesOf("{}"), "application/json", "mvt")).toBe(false);
    expect(isTileBody(bytesOf("error"), "text/plain", "mvt")).toBe(false);
    expect(isTileBody(new Uint8Array(), "application/x-protobuf", "mvt")).toBe(false);
  });
});
