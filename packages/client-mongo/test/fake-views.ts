/**
 * A real `ViewMaterializer` on a fake database and a fake clock. The first command of a run of a view waits on that clock, and
 * then the run ends. So a test holds each pass for an exact time, with no server and no wait of the computer.
 */

import { EventEmitter } from "node:events";
import type { Db, Document } from "mongodb";
import { fakeClock } from "@mark1russell7/service/testing";
import { ViewMaterializer } from "../src/storage/materializer.js";

type FakeStream = EventEmitter & { close(): Promise<void> };

/** The collection that each view reads. */
const SOURCE = "items";

/** One run of a view, with its times on the fake clock. */
export interface FakeRun {
  readonly partition: string;
  readonly view: string;
  readonly start: number;
  end: number;
}

/** The parts of the fake. */
export interface FakeViewsOptions {
  /** The names of the views of each partition, in the order of their runs. */
  readonly views: ReadonlyMap<string, readonly string[]>;
  /** The time of a run of a view, in milliseconds. */
  runMs(partition: string, view: string): number;
  /** The size of the pool. The default gives 32 places. */
  readonly poolSize?: number;
}

/** The materializer after its start. The runs of the start take no time, and `runs` does not have them. */
export async function fakeViews({ views, runMs, poolSize = 100 }: FakeViewsOptions) {
  const clock = fakeClock();
  const streams = new Map<string, FakeStream>();
  const runs: FakeRun[] = [];
  const logs: string[] = [];
  let started = false;
  const documents = [...views].flatMap(([partition, names]) => names.map((name): Document => ({ _id: name, _part: partition, collections: [SOURCE], pipeline: [], targetCollection: `out-${name}` })));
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
    // The first command of a run reads the status of its view. The run ends with an error there, and its time counts as the time of a run
    aggregate: ([stage]: Array<{ $match: Document }>) => ({
      toArray: async () => {
        if (started) {
          const { _id: view, _part: partition } = stage!.$match as { _id: string; _part: string };
          const run: FakeRun = { partition, view, start: clock.now(), end: Number.NaN };
          runs.push(run);
          await new Promise<void>((resolve) => clock.after(runMs(partition, view), resolve));
          run.end = clock.now();
        }
        throw new TypeError("the fake runs no pipeline");
      },
    }),
  });
  const db = { databaseName: "fake", client: { options: { maxPoolSize: poolSize } }, collection, listCollections: () => ({ toArray: async () => [] }) } as unknown as Db;
  const materializer = new ViewMaterializer({ db: () => db, clock, logger: { log: (_level, message) => void logs.push(message) } });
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
