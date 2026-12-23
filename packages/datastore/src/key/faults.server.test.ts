/**
 * The faults of a real network for the stores of keys and of files: a proxy of rigor-proxy is between the adapter and its
 * server, and a seeded plan of rigor-chaos cuts, resets and delays its connections. The client then opens the next
 * connection, as after a restart of the server.
 *
 * The servers in memory are on a socket, and they have no condition. A real server is in CI only: set `REDIS_TEST_URL`,
 * `ETCD_TEST_URL`, or `S3_TEST_ENDPOINT` with its two keys.
 */

import { randomBytes } from "node:crypto";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { payloadHash, signSigV4 } from "polite-crawler/api";
import { describe, expect, it } from "vitest";
import { checkRead, checkWrite, type Counts } from "../../test/fault-checks.js";
import { etcdServer, reconnecting, redisServer, s3Server, type LocalServer } from "../../test/key-servers.js";
import { openDatastore, type Datastore, type StoreAdapter } from "../contract/index.js";
import { etcdAdapter, type EtcdFetch } from "../etcd/index.js";
import { redisAdapter } from "../redis/index.js";
import { s3Adapter, type S3StoreFetch } from "../s3/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";

/** An adapter on an address, with the end of its connections. */
interface Opened {
  readonly adapter: StoreAdapter;
  readonly close: () => Promise<void>;
}

/** This function opens an adapter on an address. The start is the start of each key of the test. */
type Open = (url: string, start: string) => Opened;

const SEEDS = [1, 2, 3, 4, 5];
/** The connections of a plan. The connections after them have no fault. */
const CONNECTIONS = 24;
const none = async (): Promise<void> => undefined;

const openRedis: Open = (url, start) => {
  const { send, close } = reconnecting(url);
  return { adapter: redisAdapter({ send, prefixOf: ({ id }) => `${start}:${id}:` }), close };
};
const openEtcd: Open = (url, start) => ({ adapter: etcdAdapter({ url, fetch: fetch as unknown as EtcdFetch, writes: true, prefixOf: ({ id }) => `${start}/${id}/` }), close: none });

const BUCKET = { bucket: "datastore-contract", region: "us-east-1" };
const credentials = { accessKeyId: process.env["S3_TEST_ACCESS_KEY"] ?? "id", secretAccessKey: process.env["S3_TEST_SECRET_KEY"] ?? "secret" };
const openS3: Open = (url, start) => ({ adapter: s3Adapter({ ...BUCKET, endpoint: url, credentials, provider: "versitygw", prefix: start, fetch: fetch as unknown as S3StoreFetch }), close: none });

/** This function gives a server that runs already. An empty address is no server. */
function running(url: string | undefined, prepare: (url: string) => Promise<void> = none): (() => Promise<LocalServer>) | undefined {
  if (url === undefined || url === "") return undefined;
  return async () => {
    await prepare(url);
    return { url, close: none };
  };
}

/** This function makes the bucket of the tests on a real server. The status 409 tells that a different test made it. */
async function makeBucket(endpoint: string): Promise<void> {
  const { url, headers } = await signSigV4({ method: "PUT", url: `${endpoint}/${BUCKET.bucket}`, headers: {}, payloadHash: await payloadHash(""), credentials, region: BUCKET.region, service: "s3", time: Date.now() });
  expect([200, 409]).toContain((await fetch(url, { method: "PUT", headers })).status);
}

/** This function runs a check on five plans, each with its own proxy. It gives the number of the faults that the proxies made. */
async function onEachPlan(start: () => Promise<LocalServer>, open: Open, check: (faulty: Datastore, clean: Datastore) => Promise<void>): Promise<number> {
  const server = await start();
  let faults = 0;
  try {
    for (const seed of SEEDS) {
      const { hostname, port } = new URL(server.url);
      const plan = faultPlan({ connections: CONNECTIONS, perConnection: 1, kinds: { cut: 2, reset: 2, delay: 1 }, within: { frame: 12 }, ranges: { delayMs: [1, 20], delayForMs: [1, 20] } }, seed);
      const proxy = await startFaultProxy({ target: { host: hostname, port: Number(port) }, plan });
      const behind = new URL(server.url);
      [behind.hostname, behind.port] = ["127.0.0.1", String(proxy.port)];
      const own = `ds-${randomBytes(6).toString("hex")}`;
      const [faulty, clean] = [open(behind.origin === "null" ? behind.href : behind.origin, own), open(server.url, own)];
      try {
        await check(openDatastore({ catalog: SHAPES_CATALOG, adapter: faulty.adapter }), openDatastore({ catalog: SHAPES_CATALOG, adapter: clean.adapter }));
        faults += proxy.records.length;
      } finally {
        await faulty.close();
        await clean.close();
        await proxy.close();
      }
    }
  } finally {
    await server.close();
  }
  return faults;
}

const KEY_SERVERS = [
  ["a Redis in memory", redisServer, openRedis],
  ["an etcd in memory", etcdServer, openEtcd],
  ["a real Redis", running(process.env["REDIS_TEST_URL"]), openRedis],
  ["a real etcd", running(process.env["ETCD_TEST_URL"]), openEtcd],
] as const;

describe.each(KEY_SERVERS)("the keys of %s behind a network with faults", (_name, start, open) => {
  it.runIf(start !== undefined)("lose no write with a success answer, and each fault tells the truth", { timeout: 120_000 }, async () => {
    const count: Counts = { done: 0, none: 0, kept: 0 };
    const faults = await onEachPlan(start!, open, async (faulty, clean) => {
      const [keys, stored] = [faulty.keySpace("cache"), clean.keySpace("cache")];
      const state = async (): Promise<Record<string, unknown>> => Object.fromEntries((await stored.entries()).map(({ key, value }) => [key, value]));
      for (let n = 0; n < 40; n++) {
        const key = `k${n % 3}`;
        const isDelete = n % 5 === 4;
        const wanted = ({ [key]: _old, ...others }: Record<string, unknown>): Record<string, unknown> => (isDelete ? others : { ...others, [key]: n });
        await checkWrite(count, state, wanted, () => (isDelete ? keys.delete(key) : keys.set(key, n)));
        await checkRead(async (store) => (await store.keySpace("cache").get(key))?.value, faulty, clean);
      }
    });
    // The plans reach the work: each seed gives some faults, and some writes get no success answer.
    expect(faults).toBeGreaterThan(SEEDS.length);
    expect(count.done).toBeGreaterThan(50);
    expect(count.none + count.kept).toBeGreaterThan(0);
  });
});

const FILE_SERVERS = [
  ["an S3 store in memory", s3Server],
  ["a real S3 store", running(process.env["S3_TEST_ENDPOINT"], makeBucket)],
] as const;

describe.each(FILE_SERVERS)("the files of %s behind a network with faults", (_name, start) => {
  it.runIf(start !== undefined)("lose no write with a success answer, and have the bytes of each file", { timeout: 120_000 }, async () => {
    const count: Counts = { done: 0, none: 0, kept: 0 };
    const filesOf = async (store: Datastore): Promise<Record<string, readonly number[]>> => {
      const files = store.bucket("papers");
      return Object.fromEntries(await Promise.all((await files.list()).map(async ({ name }) => [name, [...(await files.get(name))!.bytes]] as const)));
    };
    const faults = await onEachPlan(start!, openS3, async (faulty, clean) => {
      for (let n = 0; n < 15; n++) {
        const name = `f${n % 2}`;
        const isDelete = n % 5 === 4;
        const wanted = ({ [name]: _old, ...others }: Record<string, readonly number[]>): Record<string, readonly number[]> => (isDelete ? others : { ...others, [name]: [n, n] });
        const files = faulty.bucket("papers");
        await checkWrite(count, () => filesOf(clean), wanted, () => (isDelete ? files.delete(name) : files.put(name, Uint8Array.of(n, n), { type: "text/plain" })));
        await checkRead(filesOf, faulty, clean);
      }
    });
    expect(faults).toBeGreaterThan(SEEDS.length);
    expect(count.done).toBeGreaterThan(20);
    expect(count.none + count.kept).toBeGreaterThan(0);
  });
});
