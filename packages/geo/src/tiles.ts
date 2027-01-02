/**
 * Map tiles on disk, the Node entry `@procedures/geo/tiles`. The root of the package stays
 * browser-safe, so the functions that read and write files are here.
 *
 * A slippy map asks for many tiles in each view. The policy of the OpenStreetMap tile servers
 * asks each client for a real `User-Agent` and for a cache. `cachedTile` gets a tile from the
 * server one time, keeps it in a folder, and gives the kept file after that. An area that was
 * shown one time works without the network.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { InvocationError } from "@procedures/client/browser";
import { BodyLimitError, type Pace, type Reply } from "polite-crawler/api";
import { geoPace, geoSend, type GeoFetch, type GeoFetchHeaders } from "./polite.js";
import { isTileBody } from "./tile-body.js";

/** A tile of a slippy map: the zoom level, the column and the row. */
export interface Tile {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

/** The address of the standard tiles of OpenStreetMap. `{z}`, `{x}` and `{y}` are filled in. */
export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** The fetch that `cachedTile` uses. A test or a host gives its own with the option `fetch`. */
export type FetchBytes = ((
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal }
) => Promise<{
  ok: boolean;
  status: number;
  /** The headers of the response. `cachedTile` reads `Retry-After` and the content type. */
  readonly headers?: GeoFetchHeaders | undefined;
  arrayBuffer(): Promise<ArrayBuffer>;
}>) & {
  /** The examination of a URL by a fetch with a host policy, before the request waits for its turn (`GeoFetch`). */
  readonly check?: GeoFetch["check"];
};

/** The options of `cachedTile`. */
export interface CachedTileOptions {
  /**
   * The folder of the kept tiles. Each source has its own folder in it: a tile is kept as
   * `<dir>/<server>-<hash of the source>/<z>/<x>/<y>.<extension>`. Thus two sources never share a tile.
   */
  readonly dir: string;
  /** The `User-Agent` of the requests. The policy of the tile server asks for a real one. */
  readonly userAgent: string;
  /** The address of a tile, with `{z}`, `{x}` and `{y}`. The default is `OSM_TILES`. */
  readonly source?: string | undefined;
  /** The extension of the kept files. The default is `png`. With `mvt` or `pbf`, the tiles are vector tiles. */
  readonly extension?: string | undefined;
  /** The time limit of a request, in milliseconds. The default is 20 000. */
  readonly timeoutMs?: number | undefined;
  /** The largest tile, in bytes. A larger body is not a tile. The default is 2 MiB. */
  readonly maxBytes?: number | undefined;
  /** This option replaces the global `fetch`. */
  readonly fetch?: FetchBytes | undefined;
  /**
   * The pace of the requests. The default is the pace of the process (`geoPace()`), which the procedures of this
   * package share. Your own tile server can have a faster pace: give a pace with a `policy`.
   */
  readonly pace?: Pace | undefined;
  /** This signal stops the wait for the turn of the host, and the request. */
  readonly signal?: AbortSignal | undefined;
}

/**
 * This function tells if a tile exists at its zoom level: the three numbers are integers, the zoom
 * is from 0 to `maxZoom`, and the column and the row are from 0 to 2^z - 1.
 */
export function isTile(tile: Tile, maxZoom = 19): boolean {
  const { z, x, y } = tile;
  if (!Number.isSafeInteger(z) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return false;
  if (z < 0 || z > maxZoom) return false;
  const size = 2 ** z;
  return x >= 0 && y >= 0 && x < size && y < size;
}

/** This function fills `{z}`, `{x}` and `{y}` of a tile address. */
export function tileUrl(template: string, tile: Tile): string {
  return template.replace("{z}", () => String(tile.z)).replace("{x}", () => String(tile.x)).replace("{y}", () => String(tile.y));
}

/**
 * This function gives the folder of the kept tiles of one source: the name of the server and a part of the
 * SHA-256 of the address. The name does not show the address, because its query can have the key of an API.
 */
function sourceFolder(source: string, url: URL): string {
  const server = url.hostname.replace(/[^a-z0-9.-]+/gi, "_");
  return `${server}-${createHash("sha256").update(source).digest("hex").slice(0, 16)}`;
}

/** This function gives the one function that `geoSend` uses, over the fetch of the options. The rules of that fetch for a redirect stay. */
function tileFetch(fetchBytes: FetchBytes, onSend: () => void): GeoFetch {
  const send: GeoFetch = async (url, init) => {
    onSend();
    const response = await fetchBytes(url, { headers: init.headers, signal: init.signal });
    const arrayBuffer = async (): Promise<ArrayBuffer> => response.arrayBuffer();
    // The request of a tile reads only bytes. The type of the shared fetch also has json(), and nothing calls it here.
    return { ok: response.ok, status: response.status, headers: response.headers, json: arrayBuffer, arrayBuffer };
  };
  const { check } = fetchBytes;
  return check === undefined ? send : Object.assign(send, { check });
}

/**
 * This function gives the bytes of a tile. It reads the kept file when there is one. Otherwise it
 * gets the tile from the server, keeps it, and gives it.
 *
 * - The request goes at the pace of its host, as each request of this package: one request in progress and a rest
 *   between two requests. After a 429 or a 503 the host rests longer. After a 401 or a 403 it gets no request for one
 *   hour, and the function throws. The wait for the turn of a host is not in `timeoutMs`.
 * - A tile that does not exist (`isTile` with zoom 30) throws a `RangeError`.
 * - An HTTP error, no answer in the time limit, a body larger than `maxBytes`, an empty body, or a body that is
 *   not a tile (`isTileBody`) throws an `Error`. Then the function keeps nothing.
 * - An error shows the address of the tile with no query, because a query can have the key of an API.
 * - The file is written to a temporary name first, then renamed. A stop during the write never
 *   leaves a part of a tile.
 */
export async function cachedTile(tile: Tile, options: CachedTileOptions): Promise<Uint8Array> {
  if (!isTile(tile, 30)) throw new RangeError(`cachedTile: ${JSON.stringify(tile)} is not a tile`);
  const source = options.source ?? OSM_TILES;
  const address = tileUrl(source, tile);
  const url = URL.canParse(address) ? new URL(address) : undefined;
  if (url === undefined) throw new Error("The source of the tiles is not a URL");
  const extension = options.extension ?? "png";
  const file = join(options.dir, sourceFolder(source, url), String(tile.z), String(tile.x), `${String(tile.y)}.${extension}`);
  try {
    return new Uint8Array(await readFile(file));
  } catch {
    // Not kept yet: get it one time
  }
  const shown = `${url.origin}${url.pathname}`;
  const reply = await askTile(address, shown, options);
  const bytes = reply.bytes ?? new Uint8Array();
  if (reply.status < 200 || reply.status > 299) throw new Error(`The tile server gave HTTP ${String(reply.status)} for ${shown}`);
  if (bytes.byteLength === 0) throw new Error(`The body for ${shown} is empty`);
  if (!isTileBody(bytes, reply.headers["content-type"], extension)) {
    throw new Error(`The body for ${shown} is not a tile (${reply.headers["content-type"] ?? "no content type"})`);
  }
  await mkdir(dirname(file), { recursive: true });
  // A kept tile can come from the server again, so the write does not wait for the disk.
  await writeFileAtomic(file, bytes, { fsync: false });
  return bytes;
}

/** This function sends the request of one tile at the pace of its host, and gives the reply. `shown` is the address in the errors. */
async function askTile(address: string, shown: string, options: CachedTileOptions): Promise<Reply> {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  let sent = false;
  const fetch = tileFetch(options.fetch ?? globalThis.fetch, () => {
    sent = true;
  });
  try {
    return await geoSend(
      { fetch, pace: options.pace ?? geoPace(), signal: options.signal },
      {
        source: "The tile server",
        what: "the request of a tile",
        exchange: { method: "GET", url: address, headers: { "user-agent": options.userAgent }, body: null, read: "bytes", maxBytes },
        timeoutMs: options.timeoutMs ?? 20_000,
        // The view of a map asks again for a tile that it does not have
        attempts: 1,
      }
    );
  } catch (error) {
    if (options.signal?.aborted === true || error instanceof InvocationError) throw error;
    if (error instanceof BodyLimitError) throw new Error(`The body for ${shown} is more than a tile (${String(maxBytes)} bytes)`, { cause: error });
    const message = error instanceof Error ? error.message : "";
    // The schedule of the host refused the request: its text names the host and the time
    if (!sent) throw new Error(`The request for ${shown} did not start: ${message}`, { cause: error });
    const late = /no answer in \d+ s$/.exec(message)?.[0];
    throw new Error(`The tile server did not answer for ${shown}: ${late ?? "the request failed"}`);
  }
}
