/**
 * The answer of a file for the static face: the whole file, one range of it, or 304.
 *
 * - The function opens the file one time, before the head. The size, the tag and the bytes come from that open file.
 *   Thus a build that replaces the file during the send does not mix two versions.
 * - A file that cannot open gives an error before the head, so the caller gets 500 and not half an answer.
 * - A file that becomes longer during the send goes out with its first size. A file that becomes shorter closes
 *   the connection, because the head already promised more bytes.
 */

import type { Stats } from "node:fs";
import { open } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";

/** The headers and the tag of a file answer. */
export interface FileAnswer {
  /** This function gives the `ETag` of the open file. */
  readonly tagOf: (info: Stats) => string;
  /** This function gives the headers of the answer for the tag of the file. */
  readonly headersOf: (etag: string) => Readonly<Record<string, string>>;
}

/** The code of `pipeline` when the caller closes the connection before the end of the file. */
const PREMATURE_CLOSE = "ERR_STREAM_PREMATURE_CLOSE";

/** This function gives a tag without its mark of a weak tag. `If-None-Match` compares the tags in this form (RFC 9110). */
function strongForm(tag: string): string {
  return tag.startsWith("W/") ? tag.slice(2) : tag;
}

/** This function tells if the browser has the file: `If-None-Match` is `*`, or its list has the tag. */
export function hasTag(header: string | undefined, etag: string): boolean {
  if (header === undefined) return false;
  if (header.trim() === "*") return true;
  // A tag is text in quotes and it can contain a comma, so the function reads the tags and does not split the list
  const tags = header.match(/(?:W\/)?"[^"]*"/g) ?? [];
  return tags.some((tag) => strongForm(tag) === strongForm(etag));
}

/** The bytes of an answer: from `start` to `end`, the two included. */
export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

/**
 * This function reads the header `Range` for a file of `size` bytes. It gives one range, `"unsatisfiable"` for a
 * range after the end of the file, or `undefined`: the whole file. More ranges in one header also give the whole
 * file, as RFC 9110 permits.
 */
export function rangeOf(header: string | undefined, size: number): ByteRange | "unsatisfiable" | undefined {
  const parts = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!parts) return undefined;
  const [, first = "", last = ""] = parts;
  if (first === "") {
    if (last === "") return undefined;
    // `bytes=-500`: the last 500 bytes
    const count = Math.min(Number(last), size);
    return count === 0 ? "unsatisfiable" : { start: size - count, end: size - 1 };
  }
  const start = Number(first);
  const end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  if (last !== "" && Number(last) < start) return undefined;
  return start >= size ? "unsatisfiable" : { start, end };
}

/** This function sends the file at `path`. It rejects when the file does not open, before the head of the answer. */
export async function sendFile(req: IncomingMessage, res: ServerResponse, path: string, answer: FileAnswer): Promise<void> {
  // The caller left while the face read the folder: the file does not open
  if (res.destroyed || res.closed) return;
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    const etag = answer.tagOf(info);
    const headers = { ...answer.headersOf(etag), "Accept-Ranges": "bytes" };
    if (hasTag(req.headers["if-none-match"], etag)) {
      res.writeHead(304, headers).end();
      return;
    }
    // `If-Range` with another tag asks for the whole file, because the browser has a part of an old version
    const ifRange = req.headers["if-range"];
    const wanted = req.method === "GET" && (ifRange === undefined || ifRange === etag) ? rangeOf(req.headers.range, info.size) : undefined;
    if (wanted === "unsatisfiable") {
      res.writeHead(416, { ...headers, "Content-Range": `bytes */${info.size}`, "Content-Length": "0" }).end();
      return;
    }
    const range = wanted ?? { start: 0, end: info.size - 1 };
    const length = range.end - range.start + 1;
    res.writeHead(wanted ? 206 : 200, {
      ...headers,
      ...(wanted ? { "Content-Range": `bytes ${range.start}-${range.end}/${info.size}` } : {}),
      "Content-Length": String(length),
    });
    if (req.method === "HEAD" || length === 0) {
      res.end();
      return;
    }
    const bytes = file.createReadStream({ start: range.start, end: range.end, autoClose: false });
    await pipeline(
      bytes,
      async function* (chunks: AsyncIterable<Buffer>) {
        let sent = 0;
        for await (const chunk of chunks) {
          sent += chunk.length;
          yield chunk;
        }
        // The error destroys the response: the caller sees a broken answer, and not a short one that looks complete
        if (sent < length) throw new Error(`The file became shorter during its send: ${sent} bytes of ${length}`);
      },
      res,
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== PREMATURE_CLOSE) throw error;
  } finally {
    await file.close();
  }
}
