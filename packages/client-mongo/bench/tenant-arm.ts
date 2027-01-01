/**
 * One child of `freshRun` for the tenant load bench: `--arm <arm> --case <case> --job <n> --counts <file>`.
 *
 * The child starts the writers of the case in their own processes and gives them one start time. It joins their
 * completions into the measure of one open-loop run. It reads the counters of the server over the load and the
 * grace, and adds one line to the file of the counts. It prints the p99 as the time of `freshRun`.
 *
 * With `MONGO_CONTAINER`, the child puts that container on its processors for the case. A case with `-apart` needs it.
 * MongoDB keeps the sizes of its thread pools from its start, because the change comes after that start.
 * A case with `-tmpfs` uses the server of `MONGO_TMPFS_URL`.
 */

import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { latencyQuantile, measureLoad, scheduleHeld, type Completion } from "@mark1russell7/rigor-chaos";
import { median, quantile } from "@mark1russell7/rigor-statistics";
import { MongoClient } from "mongodb";
import { ALL_CORES, BURST_AT_MS, BURST_TENANT, DRIVER_LIMIT_MS, GRACE_MS, MONGO_CORES, PARTITION_ARMS, TENANT_ARMS, WINDOW_MS, WRITER_CORES, firstLoadOf, parseTenantCase, tenantOf, writesInFlightOf, type CoreShare, type DiskRead, type JournalRead, type SecondRead, type TenantArm, type TenantCount } from "./tenant-cases.js";
import { planOf } from "./tenant-plan.js";
import { sampleOf, serverRead, totalsOf, type ServerRead, type ServerSample } from "./tenant-server.js";
import { spreadOf } from "./tenant-spread.js";

const { values } = parseArgs({ options: { arm: { type: "string" }, case: { type: "string" }, job: { type: "string" }, counts: { type: "string" } } });
const { arm, case: caseName, job, counts } = values;
if (!arm || !TENANT_ARMS.includes(arm as TenantArm) || !caseName || !job || !counts) throw new RangeError("this child needs --arm, --case, --job and --counts");

const kase = parseTenantCase(caseName);
const url = process.env[kase.tmpfs ? "MONGO_TMPFS_URL" : "MONGO_TEST_URL"];
if (!url) throw new RangeError(`the case ${caseName} needs the address of its server`);
const seed = `${job}/${process.pid}`;
const database = `tenant_bench_${process.pid}`;
const plan = planOf(caseName, seed);
const writerFile = join(dirname(fileURLToPath(import.meta.url)), "tenant-writer.ts");

interface WriterResult {
  readonly completions: Completion[];
  readonly failures: number;
  readonly writeConflicts: number;
  readonly errors: Readonly<Record<string, number>>;
  readonly writerBusy: number;
  readonly warmMs: number;
  readonly secondBefore: SecondRead;
  readonly burstSecond: SecondRead;
  readonly secondAfter: SecondRead;
  readonly worstLateMs: number;
  readonly worstLateAtMs: number;
}

const container = process.env["MONGO_CONTAINER"];
if (kase.apart && !container) throw new RangeError("a case with -apart needs MONGO_CONTAINER");
if (container) execFileSync("docker", ["update", "--cpuset-cpus", kase.apart ? MONGO_CORES : ALL_CORES, container], { stdio: "ignore" });

const writerCommand = [process.execPath, "--import", "tsx", writerFile, "--arm", arm, "--case", caseName, "--seed", seed];
const writers = Array.from({ length: kase.processes }, (_, me) => {
  const command = [...(kase.apart ? ["taskset", "-c", WRITER_CORES] : []), ...writerCommand, "--me", String(me), "--database", database];
  const child = spawn(command[0]!, command.slice(1), {
    stdio: ["pipe", "pipe", "inherit"],
    env: { ...process.env, MONGO_TEST_URL: url },
  });
  const out = createInterface({ input: child.stdout });
  const ready = new Promise<void>((resolve, reject) => {
    out.once("line", () => resolve());
    child.once("exit", (code) => reject(new Error(`a writer ended with the code ${code} before it was ready`)));
  });
  // A writer that ends with no result line fails the arm at once, with its code and signal. Otherwise the arm waits until the cap kills it, and the job does not tell which writer stopped.
  const result = new Promise<WriterResult>((resolve, reject) => {
    void ready.then(
      () => out.once("line", (line) => resolve(JSON.parse(line) as WriterResult)),
      () => undefined
    );
    child.once("close", (code, signal) => reject(new Error(`the writer ${me} of the case ${caseName} ended with the code ${code} and the signal ${signal} before it gave its result`)));
  });
  // The arm reads this rejection through Promise.all. This handler only stops a second report when the writer was not ready.
  result.catch(() => undefined);
  return { child, ready, result };
});

const admin = await MongoClient.connect(url);
const serverCounts = async (): Promise<{ started: number; aborted: number; committed: number; open: number; conflicts: number }> => {
  const status = await admin.db("admin").command({ serverStatus: 1 });
  return {
    started: Number(status["transactions"]?.["totalStarted"] ?? 0),
    aborted: Number(status["transactions"]?.["totalAborted"] ?? 0),
    committed: Number(status["transactions"]?.["totalCommitted"] ?? 0),
    open: Number(status["transactions"]?.["currentOpen"] ?? 0),
    conflicts: Number(status["metrics"]?.["operation"]?.["writeConflicts"] ?? 0),
  };
};

const serverStatus = (): Promise<unknown> => admin.db("admin").command({ serverStatus: 1 });
// A probe (CLI-96) reads the server each second. The readings add a little load, so a run takes them only on request.
const SAMPLE_SERVER = process.env["TENANT_SERVER_SAMPLES"] === "1";
/** The bound of the writes in flight of a sweep (CLI-96), for the record. The writers read the same variable. */
const WRITES_IN_FLIGHT = writesInFlightOf(process.env["TENANT_WRITES_IN_FLIGHT"]);

type CoreTimes = Map<number, { idle: number; iowait: number; total: number }>;

/** This function reads the times of each processor. The value is null where the machine has no `/proc/stat`. */
function readCores(): CoreTimes | null {
  let text: string;
  try {
    text = readFileSync("/proc/stat", "utf8");
  } catch {
    return null;
  }
  const times: CoreTimes = new Map();
  for (const line of text.split("\n")) {
    const match = /^cpu(\d+)\s+(.*)$/.exec(line);
    if (!match) continue;
    const fields = match[2]!.trim().split(/\s+/).map(Number);
    times.set(Number(match[1]), { idle: fields[3]!, iowait: fields[4]!, total: fields.slice(0, 8).reduce((sum, value) => sum + value, 0) });
  }
  return times;
}

/** This function gives the share of each processor between two reads. */
function coreShares(from: CoreTimes | null, to: CoreTimes | null): CoreShare[] | null {
  if (!from || !to) return null;
  return [...to].map(([core, end]) => {
    const start = from.get(core)!;
    const total = Math.max(end.total - start.total, 1);
    const idle = end.idle - start.idle;
    const iowait = end.iowait - start.iowait;
    return { core, busy: Number(((total - idle - iowait) / total).toFixed(3)), iowait: Number((iowait / total).toFixed(3)) };
  });
}

interface DiskTimes {
  readonly writes: number;
  readonly sectors: number;
  readonly writeMs: number;
  readonly busyMs: number;
}

/** This function reads the counters of each whole disk. The value is null where the machine has no `/proc/diskstats`. */
function readDisks(): Map<string, DiskTimes> | null {
  let text: string;
  try {
    text = readFileSync("/proc/diskstats", "utf8");
  } catch {
    return null;
  }
  const disks = new Map<string, DiskTimes>();
  for (const line of text.split("\n")) {
    const fields = line.trim().split(/\s+/);
    if (!/^(sd[a-z]+|vd[a-z]+|nvme\d+n\d+)$/.test(fields[2] ?? "")) continue;
    disks.set(fields[2]!, { writes: Number(fields[7]), sectors: Number(fields[9]), writeMs: Number(fields[10]), busyMs: Number(fields[12]) });
  }
  return disks;
}

/** This function gives the disk with the most writes between two reads. */
function diskRead(from: Map<string, DiskTimes> | null, to: Map<string, DiskTimes> | null): DiskRead | null {
  if (!from || !to) return null;
  const seconds = WINDOW_MS / 1000;
  const reads = [...to].map(([device, end]) => {
    const start = from.get(device)!;
    const writes = end.writes - start.writes;
    return { device, writes, sectors: end.sectors - start.sectors, writeMs: end.writeMs - start.writeMs, busyMs: end.busyMs - start.busyMs };
  });
  const top = reads.sort((a, b) => b.writes - a.writes)[0];
  if (!top) return null;
  return {
    device: top.device,
    writesPerSecond: Number((top.writes / seconds).toFixed(1)),
    mbPerSecond: Number(((top.sectors * 512) / 1e6 / seconds).toFixed(2)),
    msPerWrite: Number((top.writes === 0 ? 0 : top.writeMs / top.writes).toFixed(3)),
    busy: Number((top.busyMs / WINDOW_MS).toFixed(3)),
  };
}

/** This function reads the syncs of the journal. The value is null where the server does not give them. */
async function readJournal(): Promise<{ syncs: number; micros: number } | null> {
  const status = await admin.db("admin").command({ serverStatus: 1 });
  const log = status["wiredTiger"]?.["log"];
  const syncs = log?.["log sync operations"];
  const micros = log?.["log sync time duration (usecs)"];
  return syncs === undefined || micros === undefined ? null : { syncs: Number(syncs), micros: Number(micros) };
}

await Promise.all(writers.map((writer) => writer.ready));
const before = await serverCounts();
const startAt = Date.now() + 1_000;
for (const writer of writers) writer.child.stdin.write(`${startAt}\n`);

const inLoad = (async (): Promise<{ cores: CoreShare[] | null; disk: DiskRead | null; journal: JournalRead | null; server: ServerRead }> => {
  await sleep(Math.max(startAt - Date.now(), 0));
  const from = readCores();
  const disksFrom = readDisks();
  const journalFrom = await readJournal();
  const totalsFrom = totalsOf(await serverStatus());
  const loadFrom = Date.now();
  const samples: ServerSample[] | undefined = SAMPLE_SERVER ? [] : undefined;
  if (samples) {
    for (let second = 1; second * 1000 < WINDOW_MS; second++) {
      await sleep(Math.max(loadFrom + second * 1000 - Date.now(), 0));
      samples.push(sampleOf(await serverStatus(), Date.now() - loadFrom));
    }
  }
  await sleep(Math.max(loadFrom + WINDOW_MS - Date.now(), 0));
  const totalsTo = totalsOf(await serverStatus());
  const cores = coreShares(from, readCores());
  const disk = diskRead(disksFrom, readDisks());
  const journalTo = await readJournal();
  const syncs = journalFrom && journalTo ? journalTo.syncs - journalFrom.syncs : 0;
  const journal = journalFrom && journalTo
    ? { syncsPerSecond: Number((syncs / (WINDOW_MS / 1000)).toFixed(1)), msPerSync: Number((syncs === 0 ? 0 : (journalTo.micros - journalFrom.micros) / 1000 / syncs).toFixed(3)) }
    : null;
  return { cores, disk, journal, server: serverRead(totalsFrom, totalsTo, samples) };
})();

// One sample each second of the largest list of numbers in progress in a counter document. A form with no queue has a cost for each number in this list.
let pendingPeak = 0;
let counterBytesPeak = 0;
const sampler = setInterval(() => {
  // The arm `partition` has a counter document for each partition and no such list, so this read of all of them adds only load to its gate.
  if (PARTITION_ARMS.includes(arm)) return;
  admin
    .db(database)
    .collection("__storage_counters")
    .aggregate<{ pending: number; bytes: number }>([{ $project: { pending: { $size: { $ifNull: ["$pending", []] } }, bytes: { $bsonSize: "$$ROOT" } } }, { $group: { _id: null, pending: { $max: "$pending" }, bytes: { $max: "$bytes" } } }])
    .next()
    .then((sample) => {
      pendingPeak = Math.max(pendingPeak, sample?.pending ?? 0);
      counterBytesPeak = Math.max(counterBytesPeak, sample?.bytes ?? 0);
    })
    .catch(() => undefined);
}, 1000);

const results = await Promise.all(writers.map((writer) => writer.result));
clearInterval(sampler);
const { cores, disk, journal, server } = await inLoad;
const after = await serverCounts();

const end = WINDOW_MS + GRACE_MS;
const completions = results.flatMap((result) => result.completions);
const measure = measureLoad(plan, completions, end);
const failures = results.reduce((sum, result) => sum + result.failures, 0);
const driver = scheduleHeld(measure, DRIVER_LIMIT_MS);

const finished = completions.filter((entry) => entry.done !== null);
const inWindow = finished.filter((entry) => entry.done! <= WINDOW_MS).length;
const latencyOf = (entry: Completion): number => entry.done! - plan.times[entry.index]!;
const quarter = (from: number, to: number): number[] => {
  const own = finished.filter((entry) => plan.times[entry.index]! >= from && plan.times[entry.index]! < to).map(latencyOf);
  return own.length > 0 ? own : [0];
};
const drift = median(quarter(0.75 * WINDOW_MS, WINDOW_MS)) / Math.max(median(quarter(0, 0.25 * WINDOW_MS)), 0.001);
// The tenants other than the tenant of the burst: a reply counts from its plan, and a write with no reply counts at its age at the end.
const doneByIndex = new Map(completions.map((entry) => [entry.index, entry.done]));
const othersValues = plan.times.flatMap((planned, index) => {
  if (firstLoadOf(kase, index, planned)) return [];
  if (kase.burst && tenantOf(kase, index, planned) === BURST_TENANT) return [];
  const done = doneByIndex.get(index) ?? null;
  return [done === null ? Math.max(0, end - planned) : done - planned];
});
const othersP99 = quantile(othersValues, 0.99, "nearest-rank");
// The same writes from their send, so the wait before the send and the wait after it read apart.
const sentByIndex = new Map(completions.map((entry) => [entry.index, entry.sent]));
const othersFromSent = plan.times.flatMap((planned, index) => {
  if (firstLoadOf(kase, index, planned)) return [];
  if (kase.burst && tenantOf(kase, index, planned) === BURST_TENANT) return [];
  const done = doneByIndex.get(index) ?? null;
  const sent = sentByIndex.get(index);
  return done === null || sent === undefined ? [] : [done - sent];
});

// The spread over the keys and the processes (roadmap CLI-96): a first load and the tenant of the burst are not keys of the plan.
const spread = spreadOf(
  plan.times.flatMap((planned, index) => {
    if (firstLoadOf(kase, index, planned)) return [];
    const key = tenantOf(kase, index, planned);
    if (kase.burst && key === BURST_TENANT) return [];
    const done = doneByIndex.get(index) ?? null;
    return [{ key, process: index % kase.processes, ms: done === null ? Math.max(0, end - planned) : done - planned, replied: done !== null }];
  }),
  kase.processes
);

// The first loads: the time of a write counts from its plan, and the time of a load counts from the start of the burst.
const loadWrites = plan.times.flatMap((planned, index) => {
  const write = firstLoadOf(kase, index, planned);
  if (!write) return [];
  const done = doneByIndex.get(index) ?? end;
  return [{ load: write.load, planned, done }];
});
const firstLoad = loadWrites.length === 0
  ? {}
  : {
      firstLoadWrites: loadWrites.length,
      firstLoadMs: Math.max(...loadWrites.map((write) => write.done)) - BURST_AT_MS,
      firstLoadP99Ms: quantile(loadWrites.map((write) => write.done - write.planned), 0.99, "nearest-rank"),
    };

const p99Ms = latencyQuantile(measure, 0.99);
const line: TenantCount = {
  job,
  arm: arm as TenantArm,
  case: caseName,
  planned: measure.planned,
  unsent: measure.unsent,
  unfinished: measure.unfinished,
  failures,
  writesPerSecond: inWindow / (WINDOW_MS / 1000),
  p50Ms: latencyQuantile(measure, 0.5),
  p95Ms: latencyQuantile(measure, 0.95),
  p99Ms,
  othersP99Ms: othersP99,
  othersFromSentP99Ms: othersFromSent.length === 0 ? 0 : quantile(othersFromSent, 0.99, "nearest-rank"),
  drift,
  driverHeld: driver.held,
  driverWorstMs: driver.worst,
  writeConflicts: results.reduce((sum, result) => sum + result.writeConflicts, 0),
  transactionsStarted: after.started - before.started,
  transactionsAborted: after.aborted - before.aborted,
  transactionsCommitted: after.committed - before.committed,
  transactionsOpen: after.open,
  ...(WRITES_IN_FLIGHT === undefined ? {} : { writesInFlight: Number.isFinite(WRITES_IN_FLIGHT) ? WRITES_IN_FLIGHT : ("Infinity" as const) }),
  serverWriteConflicts: after.conflicts - before.conflicts,
  pendingPeak,
  counterBytesPeak,
  cores,
  disk,
  journal,
  writerBusy: results.map((result) => Number(result.writerBusy.toFixed(3))),
  warmMs: results.map((result) => Math.round(result.warmMs)),
  beforeBusy: results.map((result) => Number(result.secondBefore.busy.toFixed(3))),
  beforeLoopP99Ms: results.map((result) => Number(result.secondBefore.loopP99Ms.toFixed(1))),
  burstBusy: results.map((result) => Number(result.burstSecond.busy.toFixed(3))),
  burstLoopP99Ms: results.map((result) => Number(result.burstSecond.loopP99Ms.toFixed(1))),
  burstLoopMaxMs: results.map((result) => Number(result.burstSecond.loopMaxMs.toFixed(1))),
  connectionsMade: results.map((result) => result.burstSecond.connectionsMade),
  checkoutWaitingPeak: results.map((result) => result.burstSecond.checkoutWaitingPeak),
  burstSends: results.map((result) => result.burstSecond.sends),
  burstCommands: results.map((result) => result.burstSecond.commands),
  burstCommandP50Ms: results.map((result) => Number(result.burstSecond.commandP50Ms.toFixed(1))),
  burstCommandP99Ms: results.map((result) => Number(result.burstSecond.commandP99Ms.toFixed(1))),
  afterLoopP99Ms: results.map((result) => Number(result.secondAfter.loopP99Ms.toFixed(1))),
  worstLateMs: results.map((result) => Number(result.worstLateMs.toFixed(1))),
  worstLateAtMs: results.map((result) => Math.round(result.worstLateAtMs)),
  errors: Object.fromEntries(
    results.flatMap((result) => Object.entries(result.errors)).reduce((all, [kind, count]) => all.set(kind, (all.get(kind) ?? 0) + count), new Map<string, number>())
  ),
  ...firstLoad,
  server,
  spread,
};
appendFileSync(counts, `${JSON.stringify(line)}\n`);
await admin.db(database).dropDatabase().catch(() => undefined);
await admin.close();
console.log(JSON.stringify({ ms: Math.max(p99Ms, 0.001) }));
process.exit(0);
