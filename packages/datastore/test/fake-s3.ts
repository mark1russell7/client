/**
 * A bucket of the S3 interface in memory, as a `fetch` function. It has the requests that the adapter sends, and the
 * preconditions of a provider. A real server in CI shows that a server gives the same answers.
 */

import { createHash } from "node:crypto";
import type { S3StoreAnswer, S3StoreFetch } from "../src/s3/index.js";

/** What the bucket can do, and the faults that a test plants. */
export interface FakeBucketOptions {
  /** The bucket ignores the start of a list, as an old server does. */
  readonly ignoresStart?: boolean;
  /** The bucket ignores `If-Match` and `If-None-Match`. */
  readonly ignoresPreconditions?: boolean;
  /** The most keys of one page of a list. */
  readonly page?: number;
}

/** One request that the bucket got. */
export interface SeenRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
}

/** This function makes an empty bucket. */
export function fakeBucket({ ignoresStart = false, ignoresPreconditions = false, page = 1000 }: FakeBucketOptions = {}) {
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  const seen: SeenRequest[] = [];
  /** This function can give an answer in place of the bucket. */
  let fault: ((request: SeenRequest) => S3StoreAnswer | Error | undefined) | undefined;
  const etagOf = (bytes: Uint8Array): string => `"${createHash("md5").update(bytes).digest("hex")}"`;
  const answer = (status: number, body: Uint8Array<ArrayBuffer> | string = "", etag: string | null = null): S3StoreAnswer => ({
    status,
    headers: { get: (name) => (name === "etag" ? etag : null) },
    arrayBuffer: async () => (typeof body === "string" ? new TextEncoder().encode(body) : Uint8Array.from(body)).buffer,
    text: async () => (typeof body === "string" ? body : new TextDecoder().decode(body)),
  });
  const list = (query: URLSearchParams): S3StoreAnswer => {
    const after = query.get("continuation-token") ?? (ignoresStart ? "" : (query.get("start-after") ?? ""));
    const all = [...objects.keys()].sort().filter((key) => key.startsWith(query.get("prefix") ?? "") && key > after);
    const keys = all.slice(0, Math.min(page, Number(query.get("max-keys") ?? 1000)));
    const isCut = keys.length < all.length;
    return answer(200, `<ListBucketResult><IsTruncated>${isCut}</IsTruncated>${keys.map((key) => `<Contents><Key>${key}</Key></Contents>`).join("")}${isCut ? `<NextContinuationToken>${keys.at(-1)}</NextContinuationToken>` : ""}</ListBucketResult>`);
  };
  const fetch: S3StoreFetch = async (url, { method, headers, body }) => {
    const request = { method, url, headers };
    seen.push(request);
    const planted = fault?.(request);
    if (planted instanceof Error) throw planted;
    if (planted !== undefined) return planted;
    const { pathname, searchParams } = new URL(url);
    if (!/^AWS4-HMAC-SHA256 Credential=/.test(headers["authorization"] ?? "")) return answer(403);
    const key = pathname.split("/").slice(2).join("/");
    if (key === "") return list(searchParams);
    const old = objects.get(key);
    const etag = old === undefined ? null : etagOf(old);
    if (method === "GET" || method === "HEAD") return old === undefined ? answer(404) : answer(200, old, etag);
    if (!ignoresPreconditions) {
      if (headers["if-none-match"] === "*" && old !== undefined) return answer(412);
      if (headers["if-match"] !== undefined && headers["if-match"] !== etag) return answer(old === undefined ? 404 : 412);
    }
    if (method === "PUT") objects.set(key, Uint8Array.from(body!));
    else objects.delete(key);
    return answer(method === "PUT" ? 200 : 204);
  };
  return { fetch, objects, seen, answer, plant: (own: typeof fault) => void (fault = own) };
}
