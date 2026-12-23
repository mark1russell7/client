/** The adapters of the conformance suite, and the small switches of its runs. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { MessageChannel } from "node:worker_threads";
import { openDatabase } from "@mark1russell7/sqlite";
import { enumerateSpace } from "@mark1russell7/strategy-space";
import {
  MEMORY_SUPPORT,
  OPTIONS_SPACE,
  REPLICATED_SUPPORT,
  SQLITE_SUPPORT,
  SWITCH_NAMES,
  brokerSupport,
  createMemoryBroker,
  openBrokerLog,
  openLog,
  openMemoryLog,
  openReplica,
  openReplicatedLog,
  optionsProblems,
  type Broker,
  type ConformanceAdapter,
  type EventBackend,
  type EventOptions,
  type Replica,
  type ReplicaPort,
  type ReplicatedLog,
} from "../src/index.js";
import { BROKER_TARGETS } from "./broker-targets.js";
import { connectLog, type LogThreadHandle, type ThreadCallerOptions, type ThreadedLog } from "../src/thread-client.js";
import { serveLog, type ThreadSetup } from "../src/thread-server.js";

/** The params of a run: small limits and short times, so a small plan reaches each of them. */
const SMALL: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  "backpressure credit": { items: 4 },
  "backpressure drop-oldest": { items: 4 },
  "backpressure drop-newest": { items: 4 },
  "fanout queue": { leaseMs: 1_000 },
  "retry backoff": { tries: 3, baseMs: 10, capMs: 40 },
  "delay after": { ms: 20 },
  "expiry after": { ms: 500 },
  "priority lane": { lane: 2 },
  "batch group": { events: 3, waitMs: 30 },
  "retention age": { days: 1 },
  "retention archive": { days: 1 },
  "retention count": { events: 5 },
};

/** This function gives switches with the small params. */
export function smallOptions(values: Readonly<Record<string, string>>): EventOptions {
  return Object.fromEntries(
    Object.entries(values).map(([name, option]) => {
      const params = SMALL[`${name} ${option}`];
      return [name, params === undefined ? { option } : { option, params }];
    }),
  ) as EventOptions;
}

/** This function gives one good set of switches for a backend, from a seed. */
export function sampleOptions(adapter: ConformanceAdapter, seed: number): EventOptions {
  for (let draw = 0; ; draw += 1) {
    const durability = adapter.support.durability[(seed + draw) % adapter.support.durability.length]!;
    const [config] = enumerateSpace(OPTIONS_SPACE, { mode: "sample", n: 1, seed: seed * 1_000 + draw, draw: "walk", fixed: { durability } });
    const options = smallOptions(Object.fromEntries(SWITCH_NAMES.map((name) => [name, config!.stages[name]!.option])));
    if (adapter.support.retention.includes(options.retention!.option as never) && optionsProblems(options).length === 0) return options;
  }
}

/** The log in memory. A restart gives an empty log. */
export const memoryAdapter: ConformanceAdapter = {
  support: MEMORY_SUPPORT,
  open: (options) => {
    let log = openMemoryLog(options);
    return { backend: () => log, restart: () => void (log = openMemoryLog(options)), close: () => undefined };
  },
};

/** The log in one SQLite file. A restart closes the file and opens it again. */
export const sqliteAdapter: ConformanceAdapter = {
  support: SQLITE_SUPPORT,
  open: ({ catalog, now }) => {
    const folder = mkdtempSync(join(tmpdir(), "eventlog-conformance-"));
    let db: DatabaseSync;
    let log: EventBackend;
    const start = (): void => {
      db = openDatabase(join(folder, "log.db"));
      log = openLog({ db, catalog, now });
    };
    start();
    return {
      backend: () => log,
      restart: () => {
        db.close();
        start();
      },
      close: () => {
        db.close();
        rmSync(folder, { recursive: true, force: true });
      },
    };
  },
};

/**
 * The log on a broker. `start` makes a new broker, and each call of its `connect` is the connection of one process. A
 * restart of the log is a new connection, so the broker keeps the events.
 */
export function brokerAdapter(support: Pick<Broker, "name" | "durability">, start: () => Promise<{ connect(): Promise<Broker>; close(): Promise<void> }>): ConformanceAdapter {
  return {
    support: brokerSupport(support),
    open: async (options) => {
      const server = await start();
      let broker!: Broker;
      let log!: EventBackend;
      const connect = async (): Promise<void> => {
        broker = await server.connect();
        log = await openBrokerLog({ ...options, broker });
      };
      await connect();
      return {
        backend: () => log,
        restart: async () => {
          await broker.close();
          await connect();
        },
        close: async () => {
          await broker.close();
          await server.close();
        },
      };
    },
  };
}

/** The log on the broker in memory. */
export const memoryBrokerAdapter: ConformanceAdapter = brokerAdapter({ name: "memory-broker", durability: ["memory"] }, () => {
  const broker = createMemoryBroker();
  return Promise.resolve({ connect: () => Promise.resolve(broker), close: () => Promise.resolve() });
});

/** The two sides of a log in a thread, with a message channel in this thread between them. Each message is a copy, as with a thread. */
export function channelLog(setup: ThreadSetup, options: ThreadCallerOptions): Promise<ThreadedLog> {
  const { port1, port2 } = new MessageChannel();
  serveLog(port1, setup);
  const thread = Object.assign(port2, { terminate: async () => port2.close() });
  return connectLog(thread as unknown as LogThreadHandle, options);
}

/** The log in a thread, on one SQLite file. A restart closes the log and opens the file again. */
export const threadAdapter: ConformanceAdapter = {
  support: { ...SQLITE_SUPPORT, name: "sqlite-thread" },
  open: async ({ catalog, now }) => {
    const folder = mkdtempSync(join(tmpdir(), "eventlog-thread-"));
    const start = (): Promise<ThreadedLog> => channelLog({ path: join(folder, "log.db"), catalog }, { now });
    let log = await start();
    return {
      backend: () => log,
      restart: async () => {
        await log.close();
        log = await start();
      },
      close: async () => {
        await log.close();
        rmSync(folder, { recursive: true, force: true });
      },
    };
  },
};

/** The log on two hosts, in two files. A failover takes the primary away, and a new empty replica joins. */
export function replicatedAdapter(wrap: (replica: Replica) => ReplicaPort = (replica) => replica): ConformanceAdapter {
  return {
    support: REPLICATED_SUPPORT,
    open: ({ catalog, now }) => {
      const folder = mkdtempSync(join(tmpdir(), "eventlog-replicated-"));
      const opened: DatabaseSync[] = [];
      let files = 0;
      const file = (): { readonly path: string; readonly db: DatabaseSync } => {
        const path = join(folder, `${String((files += 1))}.db`);
        const db = openDatabase(path);
        opened.push(db);
        return { path, db };
      };
      let primary = file();
      let log!: ReplicatedLog;
      let copy!: { readonly path: string; readonly db: DatabaseSync };
      let replica!: Replica;
      const pair = (id: string, port: () => Replica): void => {
        log = openReplicatedLog({ db: primary.db, catalog, now, newLogId: () => id, replica: { apply: (batch) => wrap(port()).apply(batch) } });
      };
      const joinReplica = (id: string): void => {
        copy = file();
        replica = openReplica({ db: copy.db, catalog, now }, id);
      };
      joinReplica("probe-log");
      pair("probe-log", () => replica);
      return {
        backend: () => log,
        restart: () => pair("probe-log", () => replica),
        failover: async () => {
          replica.promote();
          primary = copy;
          joinReplica("probe-log");
          pair("probe-log", () => replica);
          await log.ship();
        },
        close: () => {
          for (const db of opened) db.close();
          rmSync(folder, { recursive: true, force: true });
        },
      };
    },
  };
}

/** The log on each broker of the tests. */
export const brokerAdapters: readonly (readonly [string, ConformanceAdapter])[] = BROKER_TARGETS.map((target) => [
  target.name,
  brokerAdapter(target.support, async () => {
    const { port, log, close } = await target.start();
    return { connect: () => target.connect({ host: "127.0.0.1", port, log }), close };
  }),
]);
