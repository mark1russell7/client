/**
 * The texts of a person on an etcd server: one request of the JSON gateway.
 *
 * - A text that reads is a request of `/v3/kv/range`. The server has no write at this path, and it refuses the fields of a write.
 * - A text that writes is a request of `/v3/kv/txn`. The server does all of its steps or none.
 * - The gateway takes a key and a value as base64. The text `"$1"` in a request is the base64 of the first value.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { NativeRow, NativeValue, StoreNative } from "../contract/native.js";
import { refusedWrite } from "../contract/refusal.js";

/** The function that sends one request. `refused` makes the error of a request that the server does not accept, from its answer. */
export type EtcdSend = (path: string, body: unknown, refused: (answer: string) => Error) => Promise<unknown>;

/** The words of the server for a request with the fields of a different request. A server that skips such a field finds no key. */
const OTHER_REQUEST = /unknown field|key is not provided/;

/** This function makes the error of a text that is not a request. */
const badText = (message: string): Error => Object.assign(new Error(message), { code: "BAD_TEXT" });

/** This function gives the request of a text, with its values in their places. */
function requestOf(text: string, values: readonly NativeValue[], encoded: (text: string) => string): Readonly<Record<string, unknown>> {
  let request: unknown;
  try {
    request = JSON.parse(text, (_name, value: unknown) => {
      const place = typeof value === "string" ? /^\$(\d+)$/.exec(value)?.[1] : undefined;
      if (place === undefined) return value;
      const own = values[Number(place) - 1];
      if (own === undefined) throw badText(`The text has the mark $${place}, and the call has ${values.length} values`);
      return encoded(String(own ?? ""));
    });
  } catch (error) {
    throw (error as { readonly code?: unknown }).code === "BAD_TEXT" ? error : badText(`The text is not JSON: ${(error as Error).message}`);
  }
  if (!isRecord(request)) throw badText('The text is one request as an object, for example {"key": "$1"}');
  return request;
}

/** The answer of a range. The gateway leaves out an empty field. */
interface Range {
  readonly kvs?: readonly Readonly<Record<string, string>>[];
  readonly count?: string;
}

/** The answer of a transaction. */
interface Txn {
  readonly succeeded?: boolean;
  readonly responses?: readonly { readonly response_range?: Range; readonly response_put?: object; readonly response_delete_range?: { readonly deleted?: string }; readonly response_txn?: Txn }[];
}

/** This function gives the two sessions of a server. */
export function etcdNative(send: EtcdSend, { encoded, decoded }: { readonly encoded: (text: string) => string; readonly decoded: (text?: string) => string }): StoreNative {
  /** This function gives a row for each key. The number of a lease can be too large for JSON, so the core makes it a text. */
  const rowsOf = ({ kvs = [], count = "0" }: Range, isCount = false): readonly NativeRow[] =>
    isCount ? [{ count: BigInt(count) }] : kvs.map(({ key, value, ...numbers }) => ({ key: decoded(key), value: decoded(value), ...Object.fromEntries(Object.entries(numbers).map(([name, one]) => [name, BigInt(one)])) }));
  const refused = (answer: string): Error => badText(`The etcd server refused the text: ${answer}`);
  /** This function gives the rows of the ranges of a transaction, and the count of the keys that it wrote. */
  const partsOf = ({ responses = [] }: Txn): { readonly rows: readonly NativeRow[]; readonly changes: number } => {
    const parts = responses.map(({ response_range: range, response_put: put, response_delete_range: drop, response_txn: txn }) =>
      txn ? partsOf(txn) : { rows: range ? rowsOf(range) : [], changes: put ? 1 : Number(drop?.deleted ?? 0) });
    return { rows: parts.flatMap(({ rows }) => rows), changes: parts.reduce((sum, { changes }) => sum + changes, 0) };
  };
  return {
    read: async (text, values, most) => {
      const request = requestOf(text, values, encoded);
      const own = Number(request["limit"] ?? 0);
      const body = { ...request, limit: String(own > 0 ? Math.min(own, most) : most) };
      const range = await send("/v3/kv/range", body, (answer) => (OTHER_REQUEST.test(answer) ? refusedWrite(". A text that reads has the fields of a range only") : refused(answer)));
      return { rows: rowsOf(range as Range, request["count_only"] === true), changes: 0 };
    },
    write: async (text, values, most) => {
      const done = (await send("/v3/kv/txn", requestOf(text, values, encoded), refused)) as Txn;
      const { rows, changes } = partsOf(done);
      // A transaction with no range tells only if its comparison was true.
      return { rows: rows.length > 0 ? rows.slice(0, most) : [{ succeeded: done.succeeded === true }], changes };
    },
  };
}
