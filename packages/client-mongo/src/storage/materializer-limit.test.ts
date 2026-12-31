/**
 * The time limit of a run of a live view on a normal place, at the calls to the driver. The database is a fake, so these tests hold the
 * options and the errors of the driver. `materializer.test.ts` holds the same limit on a real MongoDB.
 */

import { describe, expect, it } from "vitest";
import { MongoServerError, ObjectId, type Db, type Document } from "mongodb";
import { fakeClock } from "@mark1russell7/service/testing";
import { ms } from "@procedures/client";
import { RunStopped, ViewMaterializer, type MaterializedView } from "./materializer.js";
import { SLOW_RUN_MS } from "./pass-slots.js";

const VIEW: MaterializedView = { _id: "v", collections: ["items"], pipeline: [], targetCollection: "out" };

/** The error of a server that stops an operation at its `maxTimeMS`. */
const overTime = (): MongoServerError => new MongoServerError({ message: "operation exceeded time limit", code: 50, codeName: "MaxTimeMSExpired" });

/** A materializer on a fake database. Each read of a row takes `rowMs`, and then gives a row, the end or an error. */
function limited(rows: number, { rowMs = 0, error, maxTime }: { rowMs?: number; error?: Error; maxTime?: number } = {}) {
  const clock = fakeClock();
  const limits: unknown[] = [];
  let closed = 0;
  let read = 0;
  const cursor = {
    next: async () => {
      clock.block(rowMs);
      if (read < rows) return { _id: `r${read++}`, n: 1 };
      if (error) throw error;
      return null;
    },
    close: async () => void closed++,
  };
  const db = { collection: () => ({ aggregate: (_pipeline: Document[], options: Document) => (limits.push(options["maxTimeMS"]), cursor) }) } as unknown as Db;
  const materializer = new ViewMaterializer({ db: () => db, clock, log: () => undefined, ...(maxTime === undefined ? {} : { maxTime: ms(maxTime) }) });
  materializer["db"] = db;
  return {
    clock,
    limits,
    closed: () => closed,
    /** This function reads the groups of a run that must stop after `leftMs`. It gives the size of each group. */
    async groups(leftMs?: number, writeMs = 0): Promise<number[]> {
      const sizes: number[] = [];
      for await (const group of materializer["resultGroups"](VIEW, "t1", [], new ObjectId(), leftMs === undefined ? undefined : clock.now() + leftMs)) {
        sizes.push(group.length);
        clock.block(writeMs);
      }
      return sizes;
    },
  };
}

describe("the limit of a run on a normal place", () => {
  it("gives the server the time that is left, and the limit of the host on a place with no limit", async () => {
    const run = limited(1);
    await run.groups(SLOW_RUN_MS);
    await run.groups(250);
    await run.groups();
    expect(run.limits).toEqual([SLOW_RUN_MS, 250, 30_000]);
  });

  it("stops when the server stops the pipeline at that time, and closes the cursor", async () => {
    const run = limited(3, { error: overTime() });
    await expect(run.groups(SLOW_RUN_MS)).rejects.toBeInstanceOf(RunStopped);
    expect(run.closed()).toBe(1);
  });

  it.each([
    ["the limit of the host is shorter", SLOW_RUN_MS, overTime(), 200],
    ["the place has no limit", undefined, overTime(), undefined],
    ["the error is another one", SLOW_RUN_MS, new Error("no such stage"), undefined],
  ])("is an error of the view when %s", async (_when, leftMs, error, maxTime) => {
    const run = limited(0, { error, ...(maxTime === undefined ? {} : { maxTime }) });
    const failure = await run.groups(leftMs).catch((caught: unknown) => caught);
    expect(failure).not.toBeInstanceOf(RunStopped);
    expect(String(failure)).toContain("the pipeline: ");
    // The telemetry reads the class of the cause, so a failure of the server is not only an error of the view
    expect((failure as Error).cause).toBe(error);
  });

  it("starts no pipeline when no time is left", async () => {
    const run = limited(1);
    await expect(run.groups(0)).rejects.toBeInstanceOf(RunStopped);
    expect(run.limits).toEqual([]);
  });

  it("counts the time of the writes: a run stops before its next group, and not after its last one", async () => {
    await expect(limited(1_500).groups(SLOW_RUN_MS, SLOW_RUN_MS + 1)).rejects.toBeInstanceOf(RunStopped);
    expect(await limited(1_500).groups(SLOW_RUN_MS, SLOW_RUN_MS / 2)).toEqual([1_000, 500]);
    expect(await limited(500).groups(SLOW_RUN_MS, SLOW_RUN_MS + 1)).toEqual([500]);
    // The last group is full: only the read after it tells that the result is at its end
    expect(await limited(1_000).groups(SLOW_RUN_MS, SLOW_RUN_MS + 1)).toEqual([1_000]);
    expect(await limited(1_500).groups(undefined, SLOW_RUN_MS + 1)).toEqual([1_000, 500]);
  });
});

describe("a stopped run in groups of a target in a stored form", () => {
  it.each([
    [1, true],
    [0, false],
  ])("tells if it wrote a part of its rows (%i rows changed), and ends its lease", async (writes, wrote) => {
    const { materializer, released } = storageRun(writes);
    const stopped = await materializer["runStorageInGroups"](VIEW, "t1", {} as never, STORAGE, new ObjectId(), [], 1).catch((caught: unknown) => caught);
    expect(stopped).toBeInstanceOf(RunStopped);
    expect((stopped as RunStopped).wrote).toBe(wrote);
    expect(released()).toBe(1);
  });
});

describe("a command of a run that the server refuses", () => {
  const refused = new MongoServerError({ message: "the write is not valid", code: 121 });

  it("keeps the error of the driver as the cause: the write of a group", async () => {
    const { materializer } = storageRun(0);
    materializer["resultGroups"] = async function* () {
      yield [{ id: "r0", key: "k0", doc: { _id: "r0" } } as never];
    };
    const target = { bulkWrite: async () => Promise.reject(refused) };
    await expect(materializer["runInGroups"](VIEW, "t1", target as never, undefined, [], undefined)).rejects.toMatchObject({ cause: refused });
  });

  it("keeps the error of the driver as the cause: the removal of the old generations", async () => {
    const { materializer } = storageRun(0);
    const target = { deleteMany: async () => Promise.reject(refused) };
    await expect(materializer["dropOldGenerations"](target as never, "t1", { generation: new ObjectId() }, new Date())).rejects.toMatchObject({ cause: refused });
  });
});

describe("a run whose result ends in time, with many rows to remove", () => {
  it.each([
    ["in a transaction", "runInTransaction"],
    ["in a transaction of a target in a stored form", "runStorageInTransaction"],
    ["in groups of a target in a stored form", "runStorageInGroups"],
  ] as const)("stops between two groups of removals %s, and goes on with no limit on a slow place", async (_name, form) => {
    const onNormal = removalRun(form);
    await expect(onNormal.run(SLOW_RUN_MS)).rejects.toBeInstanceOf(RunStopped);
    // Each group takes 600 ms: the second one ends after the limit, so the third one does not start
    expect(onNormal.groups()).toBe(2);
    expect(onNormal.ended()).toBe(false);
    const onSlow = removalRun(form);
    expect(await onSlow.run()).toBe(true);
    expect(onSlow.groups()).toBe(3);
    expect(onSlow.ended()).toBe(true);
  });
});

/** A run with an empty result over a target with 2,500 old rows. The write of each group of removals takes 600 ms. */
function removalRun(form: "runInTransaction" | "runStorageInTransaction" | "runStorageInGroups") {
  const clock = fakeClock();
  const generation = new ObjectId();
  const old = Array.from({ length: 2_500 }, (_, index) => ({ _id: `old${index}` }));
  let groups = 0;
  let ended = false;
  const write = async (): Promise<void> => {
    groups++;
    clock.block(600);
  };
  const session = {
    startTransaction: () => undefined,
    inTransaction: () => false,
    abortTransaction: async () => undefined,
    commitTransaction: async () => void (ended = true),
    endSession: async () => undefined,
  };
  const target = {
    find: async function* () {
      yield* old;
    },
    deleteMany: write,
    bulkWrite: write,
  };
  const db = { client: { startSession: () => session }, collection: () => ({ findOne: async () => ({ _materializerStatus: { generation } }) }) } as unknown as Db;
  const materializer = new ViewMaterializer({ db: () => db, clock, log: () => undefined });
  materializer["db"] = db;
  materializer["takeLease"] = async () => true;
  materializer["renewLease"] = async () => true;
  materializer["releaseLease"] = async () => void (ended = form === "runStorageInGroups" && groups === 3);
  materializer["resultGroups"] = async function* () {};
  materializer["storageRemovals"] = async function* () {
    for (let from = 0; from < old.length; from += 1_000) yield old.slice(from, from + 1_000).map(({ _id }) => ({ storedId: _id, id: _id }));
  };
  const writer = {
    partitionFields: [],
    withPendingNumbers: async (_db: Db, _count: number, own: (first: number) => Promise<unknown>) => own(1),
    tombstone: (id: string, number: number) => ({ _id: id, _seq: number, _tomb: true }),
    prune: async () => undefined,
  };
  return {
    groups: () => groups,
    /** `true` when the run came to its commit, or to the end of its lease after its last group. */
    ended: () => ended,
    run: (leftMs?: number): Promise<boolean> => {
      const until = leftMs === undefined ? undefined : clock.now() + leftMs;
      return form === "runInTransaction"
        ? materializer["runInTransaction"](VIEW, "t1", target as never, generation, [], until)
        : materializer[form](VIEW, "t1", target as never, { writer, filter: {} } as never, generation, [], until);
    },
  };
}

/** The storage of the run below: it keeps no document. */
const STORAGE = { writer: { withPendingNumbers: async () => undefined } } as never;

/** A run whose first group has `writes` changed rows, and that stops before its second group. */
function storageRun(writes: number) {
  const materializer = new ViewMaterializer({ db: () => ({}) as Db, log: () => undefined });
  let released = 0;
  materializer["takeLease"] = async () => true;
  materializer["renewLease"] = async () => true;
  materializer["releaseLease"] = async () => void released++;
  materializer["storageWrites"] = async () => Array.from({ length: writes }, () => ({}) as never);
  materializer["resultGroups"] = async function* () {
    yield [];
    throw new RunStopped("the run is over the limit of its place");
  };
  return { materializer, released: () => released };
}
