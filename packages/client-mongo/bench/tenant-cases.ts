/**
 * The cases of the tenant load bench (roadmap CLI-95). A case is `<rate>-p<processes>`, with `-burst` at its
 * end when one tenant also sends a burst. The rate is the writes of one second over all active tenants. It
 * comes from the first guess of the scale ladder: an active tenant writes 0.2 times a second, and 10 % of
 * the tenants are active. So 20, 200 and 2,000 writes a second are the rungs of 1,000, 10,000 and 100,000 tenants.
 *
 * The arm `store` keeps all active tenants in one collection. The arm `control` puts the same tenants in
 * `CONTROL_COLLECTIONS` collections. A fail of both arms is a limit of the runner, not of the one collection.
 *
 * The suite `tenant-ceiling` asks which of the two limits the ceiling of the one collection is. Its rates are
 * between the rungs. A case with `-apart` at its end keeps MongoDB and the writers on their own processors.
 *
 * The suite `tenant-separate` asks which part of the one collection stops it. Its arms are the store with its queue off,
 * with many counters, and with both. A case with `-tmpfs` at its end uses a MongoDB with its files in memory, so no disk is in the path.
 *
 * The suite `tenant-first` adds the first loads of new tenants to the steady load. A case with `-first<n>` has n first loads in one second.
 *
 * The suite `tenant-partition` is the gate of roadmap CLI-96. Its arm `partition` is the store with the option
 * `sequence: "partition"`, so each partition has its own counter and its own write queue.
 * The suite `tenant-forms` offers more until a form of the numbers stops keeping up. Its arm `control` tells a limit of the runner.
 * A case with `-hot` at its end sends all writes to one tenant, through each process. So the queue of that tenant and its counter stay in the path.
 * A case with `-oneid` at its end sends all writes to one id of one tenant, through each process. So a rule of each id stays in the path.
 */

import type { ServerRead } from "./tenant-server.js";
import type { TenantSpread } from "./tenant-spread.js";

export const TENANT_CASES = ["20-p1", "20-p2", "20-p4", "200-p1", "200-p2", "200-p4", "2000-p1", "2000-p2", "20-p2-burst", "200-p2-burst"] as const;

/** The cases of the suite `tenant-ceiling`: each rate with MongoDB and the writers on all processors, and apart. */
export const CEILING_CASES = ["400-p2", "800-p2", "1200-p2", "400-p2-apart", "800-p2-apart", "1200-p2-apart"] as const;

/** The cases of the suite `tenant-separate`. The rate is over the ceiling of the store, and the control of the suite `tenant-ceiling` holds it. */
export const SEPARATE_CASES = ["800-p1", "800-p2", "800-p1-tmpfs", "800-p2-tmpfs"] as const;

/** The arms of the suite `tenant-separate` that change a copy of the store. */
export const SEPARATE_ARMS = ["noqueue", "many", "neither"] as const;

/** The cases of the suite `tenant-first`: the steady load of two rungs, with 1, 5 and 10 first loads in one second. */
export const FIRST_LOAD_CASES = ["20-p2-first1", "20-p2-first10", "200-p2-first1", "200-p2-first5", "200-p2-first10"] as const;

/**
 * The cases of the suite `tenant-partition`: the rungs of 1,000, 2,000, 4,000, 10,000, 20,000 and 40,000 active tenants, with two
 * processes and more. The case `400-p2` is the case of the sweep of the bound of the writes in flight (CLI-96).
 * The gate row holds the stated limit of a partition, 200 writes a second, with its own cases and its own job: `partition-job.ts`.
 */
export const PARTITION_CASES = ["400-p2", "800-p1", "800-p2", "2000-p2", "4000-p2", "8000-p2", "8000-p4"] as const;

/** The processors of MongoDB in a case with `-apart`. */
export const MONGO_CORES = "0,1";

/** The processors of the writers in a case with `-apart`. */
export const WRITER_CORES = "2,3";

/** The processors of MongoDB in a case without `-apart`. */
export const ALL_CORES = "0-3";

/** The cases of the suite `tenant-forms`: rates over the ceiling of the store, and one tenant through two processes. */
export const FORM_CASES = ["800-p2", "1200-p4", "1600-p4", "200-p2-hot", "400-p2-hot"] as const;

/** The arms of the suite `tenant-forms` that use a copy of the store. */
export const FORM_ARMS = ["forma", "formb"] as const;

/** The arm of the suite `tenant-bound` that the suite `tenant-forms` does not have: form B with a bound on the calls in progress. */
export const BOUND_ARMS = ["formbbound", "formbbound8", "formbbound32", "formbboundid"] as const;

/** The cases of the suite `tenant-bound`: the rates where form B collapses, the hot tenant where it holds, and the burst of first loads. */
export const BOUND_CASES = ["800-p2", "1200-p4", "200-p2-hot", "400-p2-hot", "200-p2-first10"] as const;

/** The cases of the suite `tenant-burst`: the burst of first loads, on two writer processes and on four. */
export const BURST_PROBE_CASES = ["200-p2-first10", "200-p4-first10"] as const;

/** The cases of the suite `tenant-burst-warm`: the same bursts on two pools. One pool has its connections before the load, and the other has none. */
export const BURST_WARM_CASES = ["200-p2-first10", "200-p2-first10-warm", "200-p4-first10", "200-p4-first10-warm"] as const;

/** The cases of the suite `tenant-burst-pool`: the same bursts on warm pools of 5, 10 and 30 connections. */
export const BURST_POOL_CASES = ["200-p2-first10-warm5", "200-p2-first10-warm10", "200-p2-first10-warm30", "200-p4-first10-warm5", "200-p4-first10-warm10", "200-p4-first10-warm30"] as const;

/** The idle connections of the rungs of the suite `tenant-pool-cost`. 3,000 is a pool of 30 on each of 100 processes. */
export const POOL_COST_LADDER = [0, 100, 300, 1000, 3000] as const;

/** The reading of one rung of the suite `tenant-pool-cost`. */
export interface PoolCostRung {
  /** The idle connections that this rung holds open. */
  readonly connections: number;
  /** The time to open the new connections of this rung, in seconds. The driver opens one idle connection in each check of its pool. */
  readonly fillSeconds: number;
  /** The connections that the server counts, with the connections of the bench itself. */
  readonly serverConnections: number;
  readonly serverResidentMb: number;
  readonly serverAllocatedMb: number;
  /** The resident memory of the one client process that holds all the connections. */
  readonly clientResidentMb: number;
  readonly pingP50Ms: number;
  readonly pingP99Ms: number;
  readonly insertP50Ms: number;
  readonly insertP99Ms: number;
}

/** The connections that a writer of a case `-warm` with no size has before its load. The bound of the store is 16, and the bound of the arm read 22 connections at most. */
export const WARM_POOL = 30;

/** The processor, the event loop and the pool of one writer in one second of the load. */
export interface SecondRead {
  readonly busy: number;
  readonly loopP99Ms: number;
  readonly loopMaxMs: number;
  readonly connectionsMade: number;
  readonly checkoutWaitingPeak: number;
  /** The writes that the writer sent in this second. */
  readonly sends: number;
  /** The commands that ended in this second, and their times in the driver. */
  readonly commands: number;
  readonly commandP50Ms: number;
  readonly commandP99Ms: number;
}

/** The cases of the suite `tenant-bound-size`. A small bound can hold writes back at the first rate. The second rate is over the limit of the machine. The third case is the hot tenant. */
export const BOUND_SIZE_CASES = ["800-p2", "1200-p4", "400-p2-hot"] as const;

/** The cases of the suite `tenant-bound-id`. They read the cost of a rule of each id on different ids. They also read its effect on a burst on one id. */
export const BOUND_ID_CASES = ["800-p2", "400-p2-hot", "200-p2-oneid", "400-p2-oneid", "800-p2-oneid"] as const;

/**
 * The cases of each tenant suite. The plan of `stream-cost.yml` reads this map, so each CI job holds one case.
 * This file has no imports, so Node loads it in the plan without an install.
 */
export const SUITE_CASES: Readonly<Record<string, readonly string[]>> = {
  tenant: TENANT_CASES,
  "tenant-ceiling": CEILING_CASES,
  "tenant-separate": SEPARATE_CASES,
  "tenant-first": FIRST_LOAD_CASES,
  "tenant-partition": PARTITION_CASES,
  "tenant-forms": FORM_CASES,
  "tenant-forms-first": FIRST_LOAD_CASES,
  "tenant-bound": BOUND_CASES,
  "tenant-bound-size": BOUND_SIZE_CASES,
  "tenant-bound-id": BOUND_ID_CASES,
  "tenant-burst": BURST_PROBE_CASES,
  "tenant-burst-warm": BURST_WARM_CASES,
  "tenant-burst-pool": BURST_POOL_CASES,
  // These suites have their own list of steps, so one CI job starts the whole suite
  "tenant-pool-cost": ["all"],
  "tenant-order": ["all"],
  "tenant-rule": ["all"],
};

/** The arms that use a copy of the store. */
export const COPY_ARMS: readonly string[] = [...SEPARATE_ARMS, ...FORM_ARMS, ...BOUND_ARMS];

/** The arm of the gate row that is the arm `partition` with the store of the base commit, from the folder `base`. */
export const PARTITION_BASE_ARM = "partition-base";

/** The arms with a counter and a write queue for each partition. */
export const PARTITION_ARMS: readonly string[] = ["partition", PARTITION_BASE_ARM];

/** The arms of the bench. */
export type TenantArm = "store" | "control" | "partition" | typeof PARTITION_BASE_ARM | (typeof SEPARATE_ARMS)[number] | (typeof FORM_ARMS)[number] | (typeof BOUND_ARMS)[number];

/** The arms of the bench, in the order of a report. */
export const TENANT_ARMS: readonly TenantArm[] = ["store", "control", "partition", ...SEPARATE_ARMS, ...FORM_ARMS, ...BOUND_ARMS, PARTITION_BASE_ARM];

/** The writes of an active tenant in one second: the first guess of the scale ladder. */
export const WRITES_PER_TENANT = 0.2;

/** The first writes of the arm `partition` that a writer sends at one time, before the load. */
export const WARM_GROUP = 100;

/** The time of the load of a child. */
export const WINDOW_MS = 20_000;

/** The time after the load in which a write can still end. A write that ends later has no reply in the record. */
export const GRACE_MS = 30_000;

/** The size of the text of one write. */
export const TENANT_BYTES = 1_000;

/** The collections of the arm `control`. */
export const CONTROL_COLLECTIONS = 100;

/** The start of the burst of the tenant `BURST_TENANT`, and its length: 10 writes in one second. */
export const BURST_AT_MS = 5_000;
export const BURST_MS = 1_000;
export const BURST_WRITES = 10;
export const BURST_TENANT = 0;

/**
 * The writes of one first load in its peak second. One measured first load of an app has 82 writes in 28 s.
 * Its peak second has 60 writes at a cache of 512 MiB and 72 at a cache of 2,048 MiB. This bench takes the larger peak.
 */
export const FIRST_LOAD_WRITES = 72;

/**
 * The writes of each collection in that measured first load: 82 writes over 11 collections. The last entry is the
 * collection of the steady load, because the collection with the most steady writes had 2 of the 82.
 */
export const FIRST_LOAD_SPLIT = [23, 17, 10, 9, 5, 5, 4, 3, 2, 2, 2] as const;

/** The collection of each write of a first load, in turn. Each collection comes evenly, as often as its share. */
export const FIRST_LOAD_ORDER: readonly number[] = (() => {
  const total = FIRST_LOAD_SPLIT.reduce((sum: number, weight) => sum + weight, 0);
  const credit: number[] = FIRST_LOAD_SPLIT.map(() => 0);
  return Array.from({ length: total }, () => {
    FIRST_LOAD_SPLIT.forEach((weight, collection) => (credit[collection]! += weight));
    const next = credit.indexOf(Math.max(...credit));
    credit[next]! -= total;
    return next;
  });
})();

/** The server code of a write conflict. */
export const WRITE_CONFLICT = 112;

/** The most time between the plan and the send. A later send means that the run measured its driver. */
export const DRIVER_LIMIT_MS = 100;

/** The largest p99 of a write, from its planned time, of a provisional pass. It is a first reading, not a limit from runs. */
export const KEEP_UP_P99_MS = 1_000;

/** The largest share of the transactions that abort in a case of two processes or more (roadmap CLI-96). */
export const ABORT_LIMIT = 0.01;

/** The smallest share of the planned rate that a provisional pass needs. */
export const KEEP_UP_SHARE = 0.95;

/** One case, read from its id. */
export interface TenantCase {
  readonly rate: number;
  readonly processes: number;
  readonly burst: boolean;
  readonly apart: boolean;
  readonly tmpfs: boolean;
  readonly active: number;
  /** The first loads in the second of the burst. */
  readonly firstLoads: number;
  /** All writes go to one tenant. */
  readonly hot: boolean;
  /** All writes go to one id of one tenant. */
  readonly oneId: boolean;
  /** The connections that the pool of each writer has before the load. A value of 0 is a cold pool. */
  readonly warmPool: number;
}

/** This function reads a case from its id. */
export function parseTenantCase(id: string): TenantCase {
  const match = /^(\d+)-p(\d+)(-burst)?(?:-first(\d+))?(-apart)?(-tmpfs)?(-hot)?(-oneid)?(-warm(\d+)?)?$/.exec(id);
  if (!match) throw new RangeError(`the case ${id} is not <rate>-p<processes>[-burst][-first<n>][-apart][-tmpfs][-hot][-oneid][-warm[<connections>]]`);
  const rate = Number(match[1]);
  return { rate, processes: Number(match[2]), burst: match[3] !== undefined, firstLoads: Number(match[4] ?? 0), apart: match[5] !== undefined, tmpfs: match[6] !== undefined, hot: match[7] !== undefined, oneId: match[8] !== undefined, warmPool: match[9] === undefined ? 0 : Number(match[10] ?? WARM_POOL), active: match[7] !== undefined || match[8] !== undefined ? 1 : Math.round(rate / WRITES_PER_TENANT) };
}

/**
 * This function gives the tenant of an arrival. In the burst, one arrival in `(rate + 10) / 10` goes to the tenant
 * `BURST_TENANT`, so that tenant gets approximately 10 writes in that second. Each other arrival goes to the tenants in turn,
 * and each process gets a turn at each tenant, so a tenant writes through each process.
 *
 * The turn of each process starts `active / processes` tenants after the turn of the process before it. So two writes of
 * one tenant are approximately `active` arrivals apart, and a tenant writes once in `1 / WRITES_PER_TENANT` seconds, as on the ladder.
 * Before this change, the arrivals `2k` and `2k + 1` went to one tenant from two processes, approximately 1 ms apart (CLI-96 ladder run 2).
 */
export function tenantOf(kase: TenantCase, index: number, plannedMs: number): number {
  if (kase.burst && plannedMs >= BURST_AT_MS && plannedMs < BURST_AT_MS + BURST_MS) {
    const every = Math.max(1, Math.round((kase.rate + BURST_WRITES) / BURST_WRITES));
    if (index % every === 0) return BURST_TENANT;
  }
  // Each process starts its turn at another tenant, so two writes of one tenant are approximately `active` arrivals apart, not one.
  const process = index % kase.processes;
  return (Math.floor(index / kase.processes) + process * Math.floor(kase.active / kase.processes)) % kase.active;
}

/** One write of a first load: its load and its entry of `FIRST_LOAD_SPLIT`. */
export interface FirstLoadWrite {
  readonly load: number;
  readonly collection: number;
}

/**
 * This function gives the first load of an arrival, or null for a write of the steady load. In the second of the
 * burst, `FIRST_LOAD_WRITES` writes of each first load join the steady rate. So the same share of the arrivals goes to the first loads.
 */
export function firstLoadOf(kase: TenantCase, index: number, plannedMs: number): FirstLoadWrite | null {
  if (kase.firstLoads === 0 || plannedMs < BURST_AT_MS || plannedMs >= BURST_AT_MS + BURST_MS) return null;
  const writes = kase.firstLoads * FIRST_LOAD_WRITES;
  const share = writes / (kase.rate + writes);
  const turn = Math.floor(index * share);
  if (Math.floor((index + 1) * share) === turn) return null;
  return { load: turn % kase.firstLoads, collection: FIRST_LOAD_ORDER[Math.floor(turn / kase.firstLoads) % FIRST_LOAD_ORDER.length]! };
}

/** This function gives the name of a collection of a first load. The last entry of the split is the collection of the steady load of the arm. */
export function firstLoadCollection(arm: TenantArm, write: FirstLoadWrite): string {
  if (write.collection < FIRST_LOAD_SPLIT.length - 1) return `load${write.collection}`;
  return arm === "control" ? `docs${write.load % CONTROL_COLLECTIONS}` : "docs";
}

/** The share of the time of one processor in the load. */
export interface CoreShare {
  readonly core: number;
  /** The share of the time with work, without the wait for the disk. */
  readonly busy: number;
  /** The share of the time in a wait for the disk. */
  readonly iowait: number;
}

/** The disk with the most writes in the load. */
export interface DiskRead {
  readonly device: string;
  readonly writesPerSecond: number;
  readonly mbPerSecond: number;
  /** The mean time of a write of the device. */
  readonly msPerWrite: number;
  /** The share of the load in which the device had work. */
  readonly busy: number;
}

/** The journal of MongoDB in the load. */
export interface JournalRead {
  readonly syncsPerSecond: number;
  readonly msPerSync: number;
}

/** One line of the counts of a child. A time is in milliseconds, from the planned time of the write. */
export interface TenantCount {
  /** The largest list of numbers in progress that one sample of the counter documents reads. */
  readonly pendingPeak?: number;
  /** The size in bytes of the largest counter document that one sample reads. */
  readonly counterBytesPeak?: number;
  /** The write conflicts that the server retries by itself, from its own counter. A conflict in a transaction is not in this count. */
  readonly serverWriteConflicts?: number;
  readonly job: string;
  readonly arm: TenantArm;
  readonly case: string;
  readonly planned: number;
  readonly unsent: number;
  readonly unfinished: number;
  readonly failures: number;
  /** The writes that ended inside the load, for each second of the load. */
  readonly writesPerSecond: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  /** The p99 of the tenants other than the tenant of the burst. It equals `p99Ms` in a case with no burst. */
  readonly othersP99Ms: number;
  /** The median in the last quarter of the load over the median in its first quarter. A value far above 1 is a queue that grows. */
  readonly drift: number;
  readonly driverHeld: boolean;
  readonly driverWorstMs: number | null;
  /** The replies with a write conflict that the writers got in the load and the grace. A conflict in a transaction starts a retry. */
  readonly writeConflicts: number;
  /** The transactions of the server in the load and the grace. An abort that the driver retries is one more start. */
  readonly transactionsStarted: number;
  readonly transactionsAborted: number;
  /**
   * The commits of the server in the load and the grace. A start minus an abort is not a commit: a transaction that
   * is open at the last reading is neither. A record from before this field has none.
   */
  readonly transactionsCommitted?: number;
  /** The transactions that are open at the reading after the writers exit. A record from before this field has none. */
  readonly transactionsOpen?: number;
  /**
   * The option `writesInFlight` of the stores of the writers (CLI-96). An absent value is the default of the store.
   * JSON has no `Infinity`, so the record keeps the text `"Infinity"`.
   */
  readonly writesInFlight?: number | "Infinity";
  /** The processors of the machine in the load. The value is null where the machine has no `/proc/stat`. */
  readonly cores: readonly CoreShare[] | null;
  /** The disk in the load. The value is null where the machine has no `/proc/diskstats`. A record from before this field has none. */
  readonly disk?: DiskRead | null;
  /** The journal in the load. The value is null where the server does not give it. A record from before this field has none. */
  readonly journal?: JournalRead | null;
  /** The p99 of the same writes as `othersP99Ms`, from their send and not from their plan. A record from before this field has no value. */
  readonly othersFromSentP99Ms?: number;
  /** The share of one processor that each writer used in the second before the burst. */
  readonly beforeBusy?: readonly number[];
  /** The p99 of the delay of the event loop of each writer in the second before the burst. */
  readonly beforeLoopP99Ms?: readonly number[];
  /** The share of one processor that each writer used in the second of the burst. */
  readonly burstBusy?: readonly number[];
  /** The p99 of the delay of the event loop of each writer in the second of the burst. */
  readonly burstLoopP99Ms?: readonly number[];
  /** The longest delay of the event loop of each writer in the second of the burst. */
  readonly burstLoopMaxMs?: readonly number[];
  /** The connections that each writer made in the second of the burst. */
  readonly connectionsMade?: readonly number[];
  /** The most calls of each writer that waited for a connection in the second of the burst. */
  readonly checkoutWaitingPeak?: readonly number[];
  /** The writes that each writer sent in the second of the burst. */
  readonly burstSends?: readonly number[];
  /** The commands that ended on each writer in the second of the burst. */
  readonly burstCommands?: readonly number[];
  /** The median time of a command of each writer in the second of the burst, from the driver. This is the part after the send to Mongo. */
  readonly burstCommandP50Ms?: readonly number[];
  /** The p99 of the time of a command of each writer in the second of the burst, from the driver. */
  readonly burstCommandP99Ms?: readonly number[];
  /** The p99 of the delay of the event loop of each writer in the second that starts one second after the burst. */
  readonly afterLoopP99Ms?: readonly number[];
  /** The latest send of each writer against its plan. */
  readonly worstLateMs?: readonly number[];
  /** The planned time of that send, from the start of the load. */
  readonly worstLateAtMs?: readonly number[];
  /** The share of one processor that each writer used in the load. A value near 1 means that the writer is the limit. */
  readonly writerBusy?: readonly number[];
  /** The time of the first writes of each writer, before the load. A record from before this field has none. */
  readonly warmMs?: readonly number[];
  /** One message of each kind of failure, with its count. */
  readonly errors?: Readonly<Record<string, number>>;
  /** The writes of the first loads in the case. */
  readonly firstLoadWrites?: number;
  /** The time from the start of the burst to the last reply of the slowest first load. A write with no reply counts at the end of the grace. */
  readonly firstLoadMs?: number;
  /** The p99 of the writes of the first loads, from their planned times. */
  readonly firstLoadP99Ms?: number;
  /** The server in the load. A record from before this field has none. */
  readonly server?: ServerRead;
  /** The spread of the run over its keys and its processes (roadmap CLI-96). A record from before this field has none. */
  readonly spread?: TenantSpread;
}

/**
 * This function reads the bound of the writes in flight of a sweep (CLI-96) from the variable `TENANT_WRITES_IN_FLIGHT`.
 * An empty or absent text gives `undefined`: the store keeps its default. The other texts are a whole number from 1
 * to 9999, or `Infinity`. Another text is a `RangeError`.
 */
export function writesInFlightOf(text: string | undefined): number | undefined {
  if (text === undefined || text === "") return undefined;
  if (text === "Infinity") return Infinity;
  if (!/^[1-9][0-9]{0,3}$/.test(text)) throw new RangeError(`TENANT_WRITES_IN_FLIGHT must be a whole number from 1 to 9999, or Infinity, not ${JSON.stringify(text)}`);
  return Number(text);
}
