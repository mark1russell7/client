/**
 * An etcd server in memory for the tests of this machine: the paths of the JSON gateway that the adapter uses. It keeps the
 * form of the real answers: base64 texts, numbers of 64 bits as texts, and no empty field. The same tests start on a real
 * etcd in CI.
 */

import type { EtcdFetch, EtcdResponse } from "../src/etcd/index.js";

interface Kv {
  readonly value: string;
  readonly mod: number;
  readonly lease: string | undefined;
}
interface Event {
  readonly revision: number;
  readonly type?: "DELETE";
  readonly key: string;
}
/** The fields of a range request. The gateway refuses each other field. */
const RANGE_FIELDS = new Set(["key", "range_end", "limit", "revision", "sort_order", "sort_target", "serializable", "keys_only", "count_only", "min_mod_revision", "max_mod_revision", "min_create_revision", "max_create_revision"]);

/** One step of a transaction. */
interface Step {
  readonly request_put?: { key: string; value: string; lease?: string };
  readonly request_delete_range?: { key: string };
  readonly request_range?: { key: string };
}
interface Watch {
  readonly key: string;
  readonly end: string;
  readonly send: (message: unknown) => void;
  readonly cut: () => void;
}

/** The text of the bytes of a base64 text, with one character for each byte. Thus the order of two texts is the order of the bytes. */
const raw = (text: string): string => Buffer.from(text, "base64").toString("latin1");
const wire = (text: string): string => Buffer.from(text, "latin1").toString("base64");

/** A server with its controls. */
export interface FakeEtcd {
  readonly fetch: EtcdFetch;
  /** The requests that the server got. */
  readonly log: { readonly url: string; readonly path: string; readonly headers: Readonly<Record<string, string>>; readonly body: Readonly<Record<string, unknown>> }[];
  /** This function ends each open watch, as a cut of the network does. */
  cut(): void;
  /** This function removes each old revision. */
  compact(): void;
  /** The answers of the next requests, before the server does its work. A function that throws is a cut of the network. */
  readonly faults: (() => { readonly status: number; readonly text: string })[];
  /** The number of the leases that did not end. */
  leases(): number;
}

/** This function makes an empty server. */
export function fakeEtcd(clock: () => number): FakeEtcd {
  const kvs = new Map<string, Kv>();
  const leases = new Map<string, number>();
  const watches = new Set<Watch>();
  let events: Event[] = [];
  const log: FakeEtcd["log"] = [];
  const faults: FakeEtcd["faults"] = [];
  let revision = 1;
  let oldest = 1;
  let lastLease = 0;

  const header = (): object => ({ revision: String(revision) });
  const eventOf = ({ type, key, revision: at }: Event): object => ({ ...(type && { type }), kv: { key: wire(key), mod_revision: String(at) } });
  const tell = (event: Event): void => {
    events.push(event);
    for (const { key, end, send } of [...watches]) if (event.key >= key && event.key < end) send({ result: { header: header(), events: [eventOf(event)] } });
  };
  const remove = (key: string): boolean => {
    if (!kvs.delete(key)) return false;
    revision += 1;
    tell({ revision, type: "DELETE", key });
    return true;
  };
  const endLeases = (): void => {
    for (const [id, ends] of leases) {
      if (ends > clock()) continue;
      leases.delete(id);
      for (const [key, { lease }] of [...kvs]) if (lease === id) remove(key);
    }
  };

  const steps: Record<string, (body: Record<string, never>) => unknown> = {
    "/v3/kv/range": ({ key, range_end, limit, keys_only, count_only }: { key: string; range_end?: string; limit?: string; keys_only?: boolean; count_only?: boolean }) => {
      const [first, end] = [raw(key), range_end === undefined ? undefined : raw(range_end)];
      const found = [...kvs].filter(([one]) => (end === undefined ? one === first : one >= first && one < end)).sort(([a], [b]) => (a < b ? -1 : 1));
      if (count_only) return { header: header(), ...(found.length > 0 && { count: String(found.length) }) };
      const kept = found.slice(0, limit === undefined ? undefined : Number(limit));
      return { header: header(), ...(kept.length > 0 && { kvs: kept.map(([one, { value, mod }]) => ({ key: wire(one), mod_revision: String(mod), ...(value !== "" && !keys_only && { value }) })) }) };
    },
    "/v3/lease/grant": ({ TTL }: { TTL: string }) => {
      lastLease += 1;
      leases.set(String(lastLease), clock() + Number(TTL) * 1000);
      return { header: header(), ID: String(lastLease), TTL };
    },
    "/v3/lease/revoke": ({ ID }: { ID: string }) => {
      leases.delete(ID);
      return { header: header() };
    },
    "/v3/kv/txn": ({ compare = [], success, failure = [] }: { compare?: { key: string; mod_revision: string }[]; success: Step[]; failure?: Step[] }) => {
      const succeeded = compare.every(({ key, mod_revision }) => (kvs.get(raw(key))?.mod ?? 0) === Number(mod_revision));
      const responses = (succeeded ? success : failure).map(({ request_put: put, request_delete_range: drop, request_range: range }) => {
        if (range !== undefined) return { response_range: steps["/v3/kv/range"]!(range as never) };
        if (drop !== undefined) return { response_delete_range: remove(raw(drop.key)) ? { deleted: "1" } : {} };
        revision += 1;
        kvs.set(raw(put!.key), { value: put!.value, mod: revision, lease: put!.lease });
        tell({ revision, key: raw(put!.key) });
        return { response_put: {} };
      });
      return { header: header(), ...(succeeded && { succeeded }), ...(responses.length > 0 && { responses }) };
    },
  } as never;

  /** This function gives an answer whose bytes come in small chunks, so a line and a character can be in two chunks. */
  const answer = (status: number, chunks: AsyncIterable<Uint8Array>): EtcdResponse => ({ ok: status === 200, status, body: chunks });
  async function* small(text: string): AsyncIterable<Uint8Array> {
    const bytes = Buffer.from(text, "utf8");
    for (let at = 0; at < bytes.length; at += 97) yield bytes.subarray(at, at + 97);
  }

  /** This function gives the answer of a watch: it has no end until a cut or an abort. */
  async function* watch({ key, range_end, start_revision }: { key: string; range_end: string; start_revision?: string }, signal: Parameters<EtcdFetch>[1]["signal"]): AsyncIterable<Uint8Array> {
    const waiting: string[] = [];
    let isCut = false;
    let wake = (): void => undefined;
    const own: Watch = {
      key: raw(key),
      end: raw(range_end),
      send: (message) => {
        waiting.push(`${JSON.stringify(message)}\n`);
        wake();
      },
      cut: () => {
        isCut = true;
        watches.delete(own);
        wake();
      },
    };
    signal!.addEventListener("abort", own.cut, { once: true });
    own.send({ result: { header: header(), created: true } });
    if (start_revision !== undefined && Number(start_revision) < oldest) {
      own.send({ result: { header: header(), canceled: true, compact_revision: String(oldest) } });
      isCut = true;
    } else {
      const old = events.filter((event) => start_revision !== undefined && event.revision >= Number(start_revision) && event.key >= own.key && event.key < own.end);
      if (old.length > 0) own.send({ result: { header: header(), events: old.map(eventOf) } });
      watches.add(own);
    }
    try {
      for (;;) {
        for (const text of waiting.splice(0)) yield* small(text);
        if (isCut) return;
        if (waiting.length === 0) await new Promise<void>((resolve) => (wake = resolve));
      }
    } finally {
      watches.delete(own);
    }
  }

  return {
    log,
    faults,
    cut: () => [...watches].forEach((one) => one.cut()),
    compact: () => {
      events = [];
      oldest = revision;
    },
    leases: () => leases.size,
    fetch: async (url, { headers, body, signal }) => {
      const { pathname: path } = new URL(url);
      const input = JSON.parse(body) as Record<string, never>;
      log.push({ url, path, headers, body: input });
      const fault = faults.shift()?.();
      if (fault !== undefined) return answer(fault.status, small(fault.text));
      endLeases();
      if (path === "/v3/kv/range") {
        const other = Object.keys(input).find((name) => !RANGE_FIELDS.has(name));
        const message = other !== undefined ? `unknown field "${other}" in etcdserverpb.RangeRequest` : input["key"] === undefined ? "etcdserver: key is not provided" : undefined;
        if (message !== undefined) return answer(400, small(JSON.stringify({ error: message, code: 3, message })));
      }
      if (path === "/v3/watch") return answer(200, watch(input["create_request"]!, signal));
      return answer(200, small(JSON.stringify(steps[path]!(input))));
    },
  };
}
