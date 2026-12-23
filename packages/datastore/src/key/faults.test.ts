/**
 * The faults of the connections of the key stores and of the file store with the S3 interface: seeded plans of rigor-chaos cut and reset the
 * requests of the adapters of Redis, etcd and S3. The servers are in memory, and one request is one connection of the plan. A second
 * adapter reads the same server with no fault, and it tells what the store has.
 */

import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fakeEtcd } from "../../test/fake-etcd.js";
import { fakeRedis } from "../../test/fake-redis.js";
import { fakeBucket } from "../../test/fake-s3.js";
import { behindFaults, STORE_SECRET, type BehindFaults } from "../../test/faulty-adapter.js";
import { openDatastore, StoreFault, type Datastore, type StoreAdapter } from "../contract/index.js";
import { etcdAdapter, type EtcdResponse } from "../etcd/index.js";
import { redisAdapter } from "../redis/index.js";
import { s3Adapter, type S3ProviderName } from "../s3/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";

/** A server in memory. It gives an adapter whose requests go through a function. */
type Server = () => (behind: BehindFaults) => StoreAdapter;

const direct: BehindFaults = (run) => run();
const storeOn = (adapter: StoreAdapter): Datastore => openDatastore({ catalog: SHAPES_CATALOG, adapter });

/** This function makes a server of etcd. The function `lost` gives what the client sees of an answer that a fault stopped. */
const etcd =
  (lost: (answer: EtcdResponse, error: unknown) => EtcdResponse): Server =>
  () => {
    const server = fakeEtcd(() => 0);
    return (behind) =>
      etcdAdapter({
        url: "http://etcd.test:2379",
        writes: true,
        fetch: async (url, request) => {
          let answer: EtcdResponse | undefined;
          return behind(async () => (answer = await server.fetch(url, request))).catch((error: unknown) => {
            if (answer === undefined) throw error;
            return lost(answer, error);
          });
        },
      });
  };

/** The stores of keys: each way in which a client loses an answer. */
const KEY_STORES: readonly (readonly [string, Server])[] = [
  ["Redis", () => {
    const server = fakeRedis(() => 0);
    return (behind) => redisAdapter({ ...server, send: (words) => behind(() => server.send(words)) });
  }],
  ["etcd", etcd((_answer, error) => {
    throw error;
  })],
  ["etcd with an answer that ends in the middle", etcd((answer, error) => ({
    ...answer,
    body: (async function* () {
      for await (const chunk of answer.body!) {
        yield chunk.subarray(0, chunk.length >> 1);
        throw error;
      }
    })(),
  }))],
  ["etcd behind a proxy that gives its own answer", etcd((answer) => ({ ...answer, ok: false, status: 504 }))],
];

const s3 =
  (provider: S3ProviderName, status?: number): Server =>
  () => {
    const bucket = fakeBucket({ ignoresPreconditions: provider === "b2" });
    return (behind) =>
      s3Adapter({
        endpoint: "https://s3.example.test/",
        bucket: "store",
        region: "test-1",
        credentials: { accessKeyId: "AKIDPLANTED", secretAccessKey: STORE_SECRET },
        provider,
        fetch: (url, request) =>
          behind(() => bucket.fetch(url, request)).catch((error: unknown) => {
            if (status === undefined) throw error;
            return bucket.answer(status, STORE_SECRET);
          }),
      });
  };

/** The stores of files: the three ways of a provider to compare a version, and a proxy that gives its own answer. */
const FILE_STORES: readonly (readonly [string, Server])[] = [
  ["S3 with each precondition", s3("aws")],
  ["S3 with no conditional delete", s3("r2")],
  ["S3 with no precondition", s3("b2")],
  ["S3 behind a proxy that gives its own answer", s3("aws", 503)],
];

/** This function gives a plan that stops about one request of five. */
function planOf(seed: number): FaultPlan {
  const plan = faultPlan({ connections: 400, perConnection: 1, kinds: { cut: 1, reset: 1, delay: 8 }, within: { frame: 1 }, ranges: { delayMs: [1, 1], delayForMs: [1, 1] } }, seed);
  // A delay changes nothing here: the calls of a test come one after the other.
  return faultPlanOf(plan.faults.filter(({ kind }) => kind !== "delay"));
}

const cutAt = (connection: number, direction: Fault["direction"]): Fault => ({ connection, direction, at: { frame: 0 }, kind: "cut" });

/** What occurred in some writes: the success answers, the faults that changed nothing, and the faults that lost only the answer. */
interface Counts {
  done: number;
  none: number;
  kept: number;
}

/**
 * This function does one write, and compares the store with the state before it and with the state that the write must give. The
 * error of a fault tells the truth, and it has no text of the store.
 */
async function checkWrite<S>(count: Counts, state: () => Promise<S>, wanted: (before: S) => S, call: () => Promise<unknown>): Promise<void> {
  const before = await state();
  const answer = await call().then(() => "ok" as const, (error: unknown) => error);
  const after = await state();
  if (answer === "ok") {
    count.done++;
    expect(after).toEqual(wanted(before));
    return;
  }
  expect(answer).toBeInstanceOf(StoreFault);
  const { changed, retryable, message } = answer as StoreFault;
  expect(message).not.toContain(STORE_SECRET);
  expect(retryable).toBe(changed === "nothing");
  if (changed === "nothing" || canonicalJson(after) === canonicalJson(before)) {
    count.none++;
    expect(after).toEqual(before);
  } else {
    count.kept++;
    expect(after).toEqual(wanted(before));
  }
}

/** This function reads through the faults, and gives the answer or the fault of a read. */
async function checkRead<T>(read: (store: Datastore) => Promise<T>, faulty: Datastore, clean: Datastore): Promise<void> {
  const answer = await read(faulty).catch((error: unknown) => error);
  if (answer instanceof Error) expect(answer).toMatchObject({ name: "StoreFault", work: "read", changed: "nothing", retryable: true });
  else expect(answer).toEqual(await read(clean));
}

const NAMES = ["a", "b"];

/** One write of a key: a set, a set with the current version, a delete, or an add. */
const keySteps = fc.array(
  fc.record({ kind: fc.constantFrom("set" as const, "swap" as const, "delete" as const, "add" as const), key: fc.constantFrom(...NAMES), n: fc.nat(99), seconds: fc.option(fc.constant(60), { nil: undefined }) }),
  { minLength: 1, maxLength: 12 },
);

describe.each(KEY_STORES)("the keys of %s behind faults", (_name, makeServer) => {
  it("lose no write with a success answer, and each fault tells the truth", async () => {
    const count: Counts = { done: 0, none: 0, kept: 0 };
    await fc.assert(
      fc.asyncProperty(keySteps, fc.nat(1_000_000), async (steps, seed) => {
        const connect = makeServer();
        const clean = storeOn(connect(direct));
        const faulty = storeOn(connect(behindFaults(planOf(seed))));
        const [stored, keys] = [clean.keySpace("cache"), faulty.keySpace("cache")];
        const state = async (): Promise<Record<string, unknown>> => Object.fromEntries((await stored.entries()).map(({ key, value }) => [key, value]));
        for (const { kind, key, n, seconds } of steps) {
          const version = kind === "swap" ? ((await stored.get(key))?.version ?? null) : undefined;
          const wanted = (before: Record<string, unknown>): Record<string, unknown> => {
            const { [key]: old, ...others } = before;
            return kind === "delete" ? others : { ...others, [key]: kind === "add" ? Number(old ?? 0) + n : n };
          };
          const calls = {
            set: () => keys.set(key, n, { seconds }),
            swap: () => keys.set(key, n, { seconds, expectedVersion: version }),
            delete: () => keys.delete(key),
            add: () => keys.add(key, n, { seconds }),
          };
          await checkWrite(count, state, wanted, calls[kind]);
          await checkRead(async (store) => (await store.keySpace("cache").get(key))?.value, faulty, clean);
          await checkRead((store) => store.keySpace("cache").entries(), faulty, clean);
        }
      }),
      { seed: seedOf("datastore: faults in the requests of the key stores"), numRuns: 60 },
    );
    // The plans reach the three cases: a success, a write that is not there, and a write that lost only its answer.
    expect([count.done > 50, count.none > 10, count.kept > 10]).toEqual([true, true, true]);
  });
});

/** One change of a file: a write of its bytes, or a delete. A write keeps two versions at random. */
const fileSteps = fc.array(fc.record({ kind: fc.constantFrom("put" as const, "put" as const, "delete" as const), name: fc.constantFrom(...NAMES), n: fc.nat(99), size: fc.integer({ min: 1, max: 3 }) }), { minLength: 1, maxLength: 8 });

describe.each(FILE_STORES)("the files of %s behind faults", (_name, makeServer) => {
  /** This function gives the bytes of each file of a store. A file with no bytes is an error. */
  const filesOf = async (store: Datastore): Promise<Record<string, readonly number[]>> => {
    const files = store.bucket("papers");
    const found = await Promise.all((await files.list()).map(async ({ name }) => [name, [...(await files.get(name))!.bytes]] as const));
    return Object.fromEntries(found);
  };

  it("lose no write with a success answer, have the bytes of each file, and each fault tells the truth", async () => {
    const count: Counts = { done: 0, none: 0, kept: 0 };
    await fc.assert(
      fc.asyncProperty(fileSteps, fc.nat(1_000_000), async (steps, seed) => {
        const connect = makeServer();
        const clean = storeOn(connect(direct));
        const faulty = storeOn(connect(behindFaults(planOf(seed))));
        for (const { kind, name, n, size } of steps) {
          const bytes = Array.from({ length: size }, () => n);
          const wanted = ({ [name]: _old, ...others }: Record<string, readonly number[]>): Record<string, readonly number[]> => (kind === "delete" ? others : { ...others, [name]: bytes });
          const files = faulty.bucket("papers");
          await checkWrite(count, () => filesOf(clean), wanted, () => (kind === "delete" ? files.delete(name) : files.put(name, Uint8Array.from(bytes), { type: "text/plain" })));
          await checkRead(filesOf, faulty, clean);
        }
      }),
      { seed: seedOf("datastore: faults in the requests of the file stores"), numRuns: 100 },
    );
    expect([count.done > 20, count.none > 10, count.kept > 5]).toEqual([true, true, true]);
  });

  it("have their bytes after a cut at each request of a write and of a delete", async () => {
    const put = (store: Datastore, n: number) => store.bucket("papers").put("a", Uint8Array.of(n), { type: "text/plain" });
    for (const call of [(store: Datastore) => put(store, 2), (store: Datastore) => store.bucket("papers").delete("a")]) {
      let isDone = false;
      for (let request = 0; !isDone; request++) {
        for (const direction of ["up", "down"] as const) {
          const connect = makeServer();
          const clean = storeOn(connect(direct));
          await put(clean, 1);
          let requests = 0;
          const behind = behindFaults(faultPlanOf([cutAt(request, direction)]));
          const faulty = storeOn(connect((run) => (requests++, behind(run))));
          const answer = await call(faulty).then(() => "ok" as const, (error: unknown) => error);
          if (answer !== "ok") expect(answer).toMatchObject({ name: "StoreFault", code: expect.stringMatching(/^STORE_(?:CUT|TIMEOUT)$/), changed: "unknown" });
          const files = await filesOf(clean);
          // The old file, the new file or no file. In each case, the file in the list has its bytes.
          expect([{ a: [1] }, { a: [2] }, {}]).toContainEqual(files);
          expect(request).toBeLessThan(40);
          isDone = requests <= request;
          // The same call with no fault ends well, and it has the wanted file.
          await call(clean);
          expect([{ a: [2] }, {}]).toContainEqual(await filesOf(clean));
        }
      }
    }
  });
});
