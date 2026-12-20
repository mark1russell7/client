/**
 * The pure parsers of the JSON of `etcdctl`, with no process.
 *
 * `etcdctl` writes the ids of clusters, members and leases as 64-bit integers, and `JSON.parse`
 * rounds them. So the parser puts each of these ids in quotes before the parse. The keys and the
 * values of the JSON are base64 text, so no key and no value can look like an id field.
 */

import { fieldOf, isRecord, textOf } from "@mark1russell7/optional/read";

/** One key and its value */
export interface KeyValue {
  key: string;
  value: string;
  createRevision: number;
  modRevision: number;
  /** The count of writes of the key since its creation */
  version: number;
  /** The id of the lease of the key, in hexadecimal */
  lease?: string;
}

/** The encoding of the keys and the values of an output */
export type ValueEncoding = "utf8" | "base64";

/** The output of `etcdctl` is not the JSON of the command. */
export class EtcdctlOutputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "ETCDCTL_OUTPUT" as const;
  override readonly name: string = "EtcdctlOutputError";
}

/** The fields that hold a 64-bit id */
const ID_FIELDS = /"(cluster_id|member_id|ID|lease)":(\d+)/g;

/** This function reads the JSON of a command. The ids are strings with all their digits. */
export function parseEtcdJson(stdout: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(stdout.replace(ID_FIELDS, '"$1":"$2"'));
  } catch {
    throw new EtcdctlOutputError("etcdctl gave no JSON");
  }
  if (!isRecord(value)) throw new EtcdctlOutputError("The JSON of etcdctl is not an object");
  return value;
}

/** This function gives the hexadecimal form of a decimal id, the form that `etcdctl` reads. */
export function leaseId(decimal: unknown): string | undefined {
  if (typeof decimal !== "string" || !/^\d+$/.test(decimal) || decimal === "0") return undefined;
  return BigInt(decimal).toString(16);
}

/** This function gives a number field. `etcdctl` leaves out a field with the value 0. */
function count(value: unknown, field: string): number {
  const number = fieldOf(value, field);
  return typeof number === "number" ? number : 0;
}

/** This function gives the revision of the header of a response. */
export function revisionOf(response: Record<string, unknown>): number {
  const revision = fieldOf(response["header"], "revision");
  if (typeof revision !== "number") throw new EtcdctlOutputError("The response of etcdctl has no revision");
  return revision;
}

/** This function reads the output of `get`. */
export function parseGet(stdout: string, encoding: ValueEncoding): { revision: number; count: number; more: boolean; kvs: KeyValue[] } {
  const response = parseEtcdJson(stdout);
  const decode = (text: string | undefined): string => (encoding === "base64" ? (text ?? "") : Buffer.from(text ?? "", "base64").toString("utf8"));
  const rows = Array.isArray(response["kvs"]) ? response["kvs"] : [];
  const kvs = rows.map((row: unknown, index): KeyValue => {
    const key = textOf(row, "key");
    if (key === undefined) throw new EtcdctlOutputError(`Row ${index} of etcdctl has no key`);
    const kv: KeyValue = {
      key: decode(key),
      value: decode(textOf(row, "value")),
      createRevision: count(row, "create_revision"),
      modRevision: count(row, "mod_revision"),
      version: count(row, "version"),
    };
    const lease = leaseId(fieldOf(row, "lease"));
    if (lease !== undefined) kv.lease = lease;
    return kv;
  });
  return { revision: revisionOf(response), count: count(response, "count"), more: response["more"] === true, kvs };
}

/** This function reads the output of `lease grant`. */
export function parseLeaseGrant(stdout: string): { id: string; ttlSeconds: number } {
  const response = parseEtcdJson(stdout);
  const id = leaseId(response["ID"]);
  const ttl = response["TTL"];
  if (id === undefined || typeof ttl !== "number") throw new EtcdctlOutputError("The response of etcdctl has no lease");
  return { id, ttlSeconds: ttl };
}

/** This function reads the lines of `etcdctl version`, or gives `undefined`. */
export function parseVersionText(stdout: string): { version: string; apiVersion?: string } | undefined {
  const version = /^etcdctl version: (\S+)/m.exec(stdout)?.[1];
  if (version === undefined) return undefined;
  const apiVersion = /^API version: (\S+)/m.exec(stdout)?.[1];
  return apiVersion === undefined ? { version } : { version, apiVersion };
}
