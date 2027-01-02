import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cachedTile, isTile, OSM_TILES, tileUrl, type FetchBytes } from "./tiles.js";

let dir: string | undefined;

afterEach(async () => {
  if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

/** A tile server that answers with `body`, and the requests that it got. */
const server = (body: Uint8Array, status = 200): { fetch: FetchBytes; asked: Array<{ url: string; agent: string | undefined }> } => {
  const asked: Array<{ url: string; agent: string | undefined }> = [];
  const fetch: FetchBytes = async (url, init) => {
    asked.push({ url, agent: init.headers["user-agent"] });
    return { ok: status >= 200 && status < 300, status, arrayBuffer: async () => body.slice().buffer };
  };
  return { fetch, asked };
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
    expect(tileUrl("https://tiles.example.com/{z}/{x}/{y}?tile={z}-{x}-{y}", { z: 3, x: 1, y: 2 })).toBe("https://tiles.example.com/3/1/2?tile=3-1-2");
  });
});

describe("cachedTile", () => {
  it("gets a tile one time with the User-Agent, keeps it, and gives the kept file after that", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const tiles = server(png);
    const options = { dir, userAgent: "geo-test/1.0 (a test)", fetch: tiles.fetch };
    expect(await cachedTile({ z: 5, x: 9, y: 11 }, options)).toEqual(png);
    expect(await cachedTile({ z: 5, x: 9, y: 11 }, options)).toEqual(png);
    expect(tiles.asked).toEqual([{ url: "https://tile.openstreetmap.org/5/9/11.png", agent: "geo-test/1.0 (a test)" }]);
    expect(new Uint8Array(await readFile(join(dir, "5", "9", "11.png")))).toEqual(png);
    expect(await readdir(join(dir, "5", "9"))).toEqual(["11.png"]);
  });

  it("sends one request for many calls of one tile at the same time, and a new request after a failure", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const tiles = server(new Uint8Array([1, 2, 3]));
    const options = { dir, userAgent: "a", fetch: tiles.fetch };
    const [first, second] = await Promise.all([cachedTile({ z: 1, x: 0, y: 0 }, options), cachedTile({ z: 1, x: 0, y: 0 }, options)]);
    expect(tiles.asked).toHaveLength(1);
    // A caller can change its bytes with no effect on the other caller
    first[0] = 9;
    expect(second).toEqual(new Uint8Array([1, 2, 3]));
    const failing = server(new Uint8Array([1]), 500);
    const failed = await Promise.allSettled([1, 2].map(() => cachedTile({ z: 1, x: 1, y: 1 }, { ...options, fetch: failing.fetch })));
    expect(failed.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
    expect(failing.asked).toHaveLength(1);
    expect(await cachedTile({ z: 1, x: 1, y: 1 }, options)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("gives the error of a folder that it cannot read, and sends no request", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    await mkdir(join(dir, "1", "0", "0.png"), { recursive: true });
    const tiles = server(new Uint8Array([1]));
    await expect(cachedTile({ z: 1, x: 0, y: 0 }, { dir, userAgent: "a", fetch: tiles.fetch })).rejects.toMatchObject({ code: "EISDIR" });
    expect(tiles.asked).toHaveLength(0);
  });

  it("stops a request at its time limit, and tells the limit", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const silent: FetchBytes = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason as Error), { once: true }));
    await expect(cachedTile({ z: 2, x: 1, y: 1 }, { dir, userAgent: "a", timeoutMs: 20, fetch: silent })).rejects.toThrow("no answer in 20 ms");
  });

  it("uses the source and the extension of its options", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const tiles = server(new Uint8Array([1]));
    await cachedTile({ z: 1, x: 1, y: 0 }, { dir, userAgent: "a", source: "https://tiles.example.com/{z}/{x}/{y}.jpg", extension: "jpg", fetch: tiles.fetch });
    expect(tiles.asked[0]?.url).toBe("https://tiles.example.com/1/1/0.jpg");
    expect(await readdir(join(dir, "1", "1"))).toEqual(["0.jpg"]);
  });

  it("keeps nothing after an HTTP error or a body that is too large", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    await expect(cachedTile({ z: 2, x: 1, y: 1 }, { dir, userAgent: "a", fetch: server(new Uint8Array([1]), 429).fetch })).rejects.toThrow(/HTTP 429/);
    await expect(cachedTile({ z: 2, x: 1, y: 1 }, { dir, userAgent: "a", maxBytes: 4, fetch: server(new Uint8Array(5)).fetch })).rejects.toThrow(/more than a tile/);
    expect(await readdir(dir)).toEqual([]);
  });

  it("reports a request that fails, and refuses a tile that does not exist", async () => {
    dir = await mkdtemp(join(tmpdir(), "geo-tiles-"));
    const down: FetchBytes = async () => {
      throw new TypeError("fetch failed");
    };
    await expect(cachedTile({ z: 2, x: 1, y: 1 }, { dir, userAgent: "a", fetch: down })).rejects.toThrow(/did not answer.*the request failed/);
    await expect(cachedTile({ z: 2, x: 4, y: 0 }, { dir, userAgent: "a", fetch: down })).rejects.toThrow(RangeError);
  });
});
