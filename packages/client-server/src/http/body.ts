/**
 * The body of a request as text or as bytes, and the JSON answer of a handler. `readJsonBody` of `@procedures/client/node` reads
 * a JSON body and throws. A handler with a signature needs the exact bytes, and a handler with no catch needs a result.
 */

import type { IncomingMessage, ServerResponse } from "node:http";

/** The reason that a body did not come. `tooLarge` tells that the body has more than the limit. */
export interface BodyFault {
  readonly error: string;
  readonly tooLarge?: true;
}

/** The result of the read of a body as text. */
export type BodyRead = { readonly text: string } | BodyFault;

/** The result of the read of a body as bytes, for a signature or for a body with a content encoding. */
export type BytesRead = { readonly bytes: Buffer } | BodyFault;

/**
 * This function reads the body of a request, up to `max` bytes. A fault of the request is a result, not an error. After the limit,
 * it keeps no byte and drops the rest, so the client gets the answer of the handler and no reset of the connection.
 * It throws a `RangeError` for a `max` that is not a number of 0 or more, because such a limit stops no body.
 */
export function readBytes(req: IncomingMessage, max: number): Promise<BytesRead> {
  if (typeof max !== "number" || !(max >= 0)) throw new RangeError(`The limit of a body is a number of 0 or more, not ${String(max)}`);
  // A request that ended before gives no event, so a wait has no end.
  if (req.readableEnded || req.destroyed) return Promise.resolve({ error: "the body was read before" });
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = (value: BytesRead): void => {
      if (done) return;
      done = true;
      resolve(value);
      chunks.length = 0;
    };
    req.on("data", (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      if (size > max) finish({ error: `the body has more than ${String(max)} bytes`, tooLarge: true });
      else chunks.push(chunk);
    });
    req.on("end", () => finish({ bytes: Buffer.concat(chunks) }));
    req.on("error", (error) => finish({ error: error.message }));
    req.on("close", () => finish({ error: "the request closed before its end" }));
  });
}

/** This function reads the body of a request as UTF-8, with the rules of `readBytes`. */
export async function readBody(req: IncomingMessage, max: number): Promise<BodyRead> {
  const read = await readBytes(req, max);
  return "bytes" in read ? { text: read.bytes.toString("utf8") } : read;
}

/** This function sends a JSON answer that no cache keeps. It does nothing after the end of the response. */
export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}
