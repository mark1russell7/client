/**
 * A real `ViewMaterializer` on a fake database and a fake clock. Only its method `run` is a fake: it waits on that clock, and
 * then it gives the outcome of the test. At the time limit of its place, it stops as a run on a server does. So a test holds each pass for an exact time, with no server and no wait of the computer.
 */

import { EventEmitter } from "node:events";
import type { Db, Document } from "mongodb";
import { fakeClock } from "@mark1russell7/service/testing";
import { RunStopped, ViewMaterializer } from "../src/storage/materializer.js";

type FakeStream = EventEmitter & { close(): Promise<void> };

/** The collection that each view reads by default. */
export const SOURCE = "items";

/** The parts of the fake database that a test can set. */
export interface FakeViewDbOptions {
  /** The documents of the views. */
  readonly documents: readonly Document[];
  readonly poolSize?: number;
  /** The answer to the question for the options of the source. */
  listCollections?(): Promise<Document[]>;
  /** The call of each read of a status, which is the first command of a run. The default is a view with no status. */
  onRead?(pipeline: Document[]): void;
}

/** A fake database with the documents of the views and one change stream for each collection. A test gives the changes to `streams`. */
export function fakeViewDb({ documents, poolSize = 100, listCollections = async () => [], onRead }: FakeViewDbOptions): { db: Db; streams: ReadonlyMap<string, EventEmitter> } {
  const streams = new Map<string, FakeStream>();
  const collection = (name: string): Document => ({
    watch: () => {
      const stream = Object.assign(new EventEmitter(), { close: async () => undefined }) as FakeStream;
      streams.set(name, stream);
      setTimeout(() => stream.emit("resumeTokenChanged", { _data: "t0" }), 0);
      return stream;
    },
    find: () => ({ toArray: async () => documents }),
    createIndex: async () => "index",
    updateOne: async () => ({}),
    aggregate: (pipeline: Document[]) => {
      onRead?.(pipeline);
      return { toArray: async () => [] };
    },
  });
  const db = { databaseName: "fake", client: { options: { maxPoolSize: poolSize } }, collection, listCollections: () => ({ toArray: listCollections }) } as unknown as Db;
  return { db, streams };
}

/** One run of a view, with its times on the fake clock. */
export interface FakeRun {
  readonly partition: string;
  readonly view: string;
  readonly start: number;
  end: number;
  /** `true` when the time limit of the place stopped the run. */
  stopped: boolean;
}

/** The parts of the fake. */
export interface FakeViewsOptions {
  /** The names of the views of each partition, in the order of their runs. */
  readonly views: ReadonlyMap<string, readonly string[]>;
  /** The time of a run of a view, in milliseconds. */
  runMs(partition: string, view: string): number;
  /** The collections that a view reads. The default is `SOURCE`, and the target of a view is `out-<view>`. */
  readonly sources?: Readonly<Record<string, readonly string[]>>;
  /** The outcome of a run: `true` when the rows of the view changed. A throw is a failed run. The default is `false`. */
  outcome?(partition: string, view: string): boolean;
  /** `true` when a stopped run wrote a part of its rows. The default is `false`. */
  readonly partly?: boolean;
  /** The size of the pool. The default gives 32 places. */
  readonly poolSize?: number;
}

/** The materializer after its start. The runs of the start take no time, and `runs` does not have them. */
export async function fakeViews({ views, runMs, sources = {}, outcome = () => false, partly = false, poolSize = 100 }: FakeViewsOptions) {
  const clock = fakeClock();
  const runs: FakeRun[] = [];
  const logs: string[] = [];
  let started = false;
  const documents = [...views].flatMap(([partition, names]) => names.map((name): Document => ({ _id: name, _part: partition, collections: sources[name] ?? [SOURCE], pipeline: [], targetCollection: `out-${name}` })));
  const { db, streams } = fakeViewDb({ documents, poolSize });
  const materializer = new ViewMaterializer({ db: () => db, clock, logger: { log: (_level, message) => void logs.push(message) } });
  materializer["run"] = async ({ _id: view }, partition, until = Number.POSITIVE_INFINITY) => {
    if (!started) return false;
    const run: FakeRun = { partition, view, start: clock.now(), end: Number.NaN, stopped: false };
    runs.push(run);
    const own = runMs(partition, view);
    const left = until - run.start;
    run.stopped = own > left;
    await new Promise<void>((resolve) => clock.after(Math.min(own, left), resolve));
    run.end = clock.now();
    if (run.stopped) throw Object.assign(new RunStopped("the fake run is over the limit of its place"), { wrote: partly });
    return outcome(partition, view);
  };
  await materializer.start();
  started = true;
  return {
    clock,
    materializer,
    runs,
    logs,
    /** This function sends one change of each partition to the stream of the source. */
    change(...partitions: string[]): void {
      for (const partition of partitions) streams.get(SOURCE)!.emit("change", { operationType: "insert", documentKey: { _id: partition }, fullDocument: { _id: partition, _part: partition } });
    },
    end: () => materializer.stop(),
  };
}
