/**
 * The rules of the gate row of the partition store. One job starts the arm `partition` with the store of the head and with
 * the store of its base commit, side by side on one runner. So the CPU model of the runner is not in the comparison.
 *
 * A round has three children: the head, the base, and the base one more time as the A/A arm. The order turns each round.
 * A round counts only when the disk was steady for its two children of the base. The rules over the rounds that count are:
 *
 * - No transaction of the head aborts, at each bound from 2 to 16 writes in flight.
 * - The head has no failed write when the base has none, and most of its children pass the absolute reading of a rung.
 * - The head completes the same share of its plan as the base, inside the noise of the base.
 * - At the default bound, the median p99 of the head is at most the limit times the median p99 of the base.
 */

import { median, noiseFloor, ranks, twoSamplePermutation } from "@mark1russell7/rigor-statistics";
import { KEEP_UP_SHARE, PARTITION_BASE_ARM, WINDOW_MS, parseTenantCase, type TenantCount } from "./tenant-cases.js";
import { readingOf } from "./tenant-reading.js";

/** The cases of the gate row: the stated limit of a partition, 200 writes a second, with two and four processes. */
export const PARTITION_GATE_CASES: readonly string[] = ["200-p2", "200-p4"];

/** The arms of a job of the gate row: the head, the base, and the base as its own A/A arm. */
export const HEAD_ARM = "partition";
export const BASE_ARM = PARTITION_BASE_ARM;
export const AA_ARM = `${PARTITION_BASE_ARM}~aa`;

/**
 * The default of the option `writesInFlight` of the store. This is a copy, because the source of the store needs the built
 * packages, and the verdict of the gate row starts with no build. A test reads that source and holds the copy.
 */
export const DEFAULT_BOUND = 8;

/** The least and the most bound of the writes in flight that the rules hold for. */
export const PAIR_BOUNDS = { least: 2, most: 16 } as const;

/** The fewest children of the base that give a noise floor of the share. A job of 3 rounds has 6. */
export const PAIR_CONTROLS = 5;

/** The largest noise floor that can decide: the loss that the absolute reading of a rung also permits. A wider floor finds no loss. */
export const PAIR_NOISE_LIMIT = Number((1 - KEEP_UP_SHARE).toFixed(6));

/**
 * The longest mean time of one sync of the journal, in ms, of a steady disk.
 *
 * The reason: `partition-records.json` has 62 jobs. None of its 143 children of the arm `partition` with a p99 of at most
 * 12 ms has a sync over 0.364 ms. Of its 43 children with a longer p99, 37 have a longer sync. So a sync over 0.37 ms marks
 * a slow disk, and the limit removes no fast child.
 */
export const DISK_LIMIT_MS = 0.37;

/** The steady rounds that a job needs, the rounds of its first try and the most rounds of the two tries. */
export interface RoundPlan {
  readonly need: number;
  readonly first: number;
  readonly most: number;
}

/** The rounds at the default bound, where the job reads the p99. The false blocks and the smallest slowdown come from this count. */
export const P99_PLAN: RoundPlan = { need: 12, first: 12, most: 24 };

/** The rounds at another bound, where the job reads only the aborts, the failures and the share of the plan. */
export const BOUND_PLAN: RoundPlan = { need: 3, first: 3, most: 6 };

/** This function gives the plan of the rounds for one bound of the writes in flight. */
export const planOfBound = (bound: number): RoundPlan => (bound === DEFAULT_BOUND ? P99_PLAN : BOUND_PLAN);

/** The fields of a child that the rules read. */
export type PairCount = Pick<TenantCount, "case" | "planned" | "unsent" | "unfinished" | "failures" | "writesPerSecond" | "p99Ms" | "transactionsAborted" | "driverHeld" | "writesInFlight" | "journal">;

/** One child of a round, with the id of its arm. The A/A arm has the id `partition-base~aa`. */
export interface PairChild {
  readonly id: string;
  readonly count: PairCount;
}

/** One round of a job, with its children in the order of their starts. */
export interface PairRound {
  readonly round: number;
  readonly children: readonly PairChild[];
}

/** The source of the arm of the base: the store of the base commit, or a copy of the store of this tree. */
export type PairSource = "base commit" | "same source";

/** One job of the gate row. */
export interface PairJob {
  /** The name of the file of the job, for a note. */
  readonly file: string;
  readonly case: string;
  readonly cpu: string;
  /** The end of the job, as an ISO time. */
  readonly at: string;
  readonly source: PairSource;
  readonly rounds: readonly PairRound[];
  /** The id of the arm of each child that stopped with an error or took longer than its cap, in the order of the starts. */
  readonly failed?: readonly string[];
  /** The transactions of the head that aborted in the steps that the job dropped after a failed child. */
  readonly droppedAborts?: number;
}

/**
 * The failed children of one side that end a job. The job starts the step of the first failed child again, because one stall
 * tells nothing about the store.
 */
export const FAILED_CHILDREN = 2;

/** The outcome of a job, a case or the gate. `no read` is not a pass. */
export type PairOutcome = "pass" | "block" | "no read";

/** The part of the runner that gives no read. The value `child` is failed children of the base, and `time` is a job that used its time. */
export type PairNoRead = "disk" | "driver" | "noise" | "child" | "time";

/** The state of one round: it counts, or a part of the runner removes it. */
export type RoundState = "steady" | "disk" | "driver";

/** The read of one job. */
export interface PairRead {
  readonly file: string;
  readonly case: string;
  readonly cpu: string;
  readonly at: string;
  readonly source: PairSource;
  readonly bound: number;
  /** The rounds that count, and all rounds of the job. */
  readonly steady: number;
  readonly rounds: number;
  /** The transactions of the head that aborted. */
  readonly aborts: number;
  /** The median share of the plan that ended inside the load. */
  readonly headShare: number | null;
  readonly baseShare: number | null;
  readonly floor: number | null;
  /** The median p99 of the head over the median p99 of the base, and the same ratio of the A/A arm. The value is null at another bound. */
  readonly ratio: number | null;
  readonly aa: number | null;
  /** The p of the rank test between the head and the base, or null at another bound. */
  readonly p: number | null;
  readonly outcome: PairOutcome;
  /** The part of the runner that gives no read, or null for the other outcomes. */
  readonly noRead: PairNoRead | null;
  readonly note: string;
}

/** This function gives the bound of the writes in flight of a child. A record with no bound has the default of the store. */
export const boundOf = (row: Pick<TenantCount, "writesInFlight">): number => (row.writesInFlight === undefined ? DEFAULT_BOUND : Number(row.writesInFlight));

/**
 * This function gives the share of its plan that a child completed inside the load. The plan of each child has its own
 * count of arrivals, so two rates do not compare and two shares do.
 */
export const planShareOf = (row: Pick<PairCount, "planned" | "writesPerSecond">): number => (row.writesPerSecond * (WINDOW_MS / 1000)) / row.planned;

/** This function tells if the disk was steady in the load of a child. A child with no read of the journal is not steady. */
export const steadyDisk = (row: Pick<PairCount, "journal">): boolean => row.journal != null && row.journal.msPerSync <= DISK_LIMIT_MS;

const isBase = (child: PairChild): boolean => child.id !== HEAD_ARM;

/**
 * This function gives the state of one round from its two children of the base only. They have the store that the change
 * does not touch, and they run beside the head. So a slow sync of the head itself cannot remove the round of the head.
 */
export function roundState(round: PairRound): RoundState {
  const base = round.children.filter(isBase).map((child) => child.count);
  if (base.some((count) => !steadyDisk(count))) return "disk";
  return base.some((count) => !count.driverHeld) ? "driver" : "steady";
}

/**
 * This function gives the transactions that aborted in the children of the head. An abort beside a late driver can come from
 * the burst of that driver, so only a driver on its schedule counts here.
 */
export const abortsOf = (head: readonly Pick<PairCount, "driverHeld" | "transactionsAborted">[]): number => head.filter((count) => count.driverHeld).reduce((sum, count) => sum + count.transactionsAborted, 0);

/** The largest p of the rank test with which a slower head blocks. The value is two-sided, so equal stores block in at most 0.0005 of the reads. */
export const BLOCK_P = 0.001;

/** The largest p of the rank test with which the job shows that the head does not have the slowdown that the gate finds. */
export const PASS_P = 0.1;

/** The limit of the ratio for one case, and the slowdown that the gate finds with it. */
export interface PairLimit {
  readonly limit: number;
  readonly finds: number;
}

/** The random splits of one rank test. A level of 0.001 is then 20 splits. */
const RANK_RUNS = 20_000;
const rankPs = new Map<string, number>();

/**
 * This function compares the times of two groups by their ranks. The p is two-sided, and `slower` tells the side of `a`. The
 * order of the arms turns each round, so two equal stores can change places. The p then holds for each runner, also for one
 * with much more noise than the runners of the records.
 */
export function rankTest(a: readonly number[], b: readonly number[]): { p: number; slower: boolean } {
  const all = ranks([...a, ...b]);
  const [own, other] = [all.slice(0, a.length), all.slice(a.length)];
  // All splits have the same sum of ranks, so the sum of one side over its middle orders the splits as the difference of the means does
  const middleSum = (a.length * (all.length + 1)) / 2;
  const statistic = (left: readonly number[]): number => {
    let sum = -middleSum;
    for (const rank of left) sum += rank;
    return sum;
  };
  const test = (): number => twoSamplePermutation(own, other, { runs: RANK_RUNS, statistic }).p;
  const slower = statistic(own) > 0;
  // With no ties, the p depends only on the sizes and on the sum of the ranks. A simulation asks for the same sums many times
  if (new Set(all).size !== all.length) return { p: test(), slower };
  const key = `${a.length}/${b.length}/${own.reduce((sum, rank) => sum + rank, 0)}`;
  if (!rankPs.has(key)) rankPs.set(key, test());
  return { p: rankPs.get(key)!, slower };
}

/** The times of the three arms over the rounds that count. */
export interface ArmTimes {
  readonly head: readonly number[];
  readonly base: readonly number[];
  readonly aa: readonly number[];
}

/** The comparison of the times of one job. The value `p` is the p of the rank test between the head and the base. */
export interface RatioRead {
  readonly ratio: number;
  readonly aa: number;
  readonly p: number;
  readonly outcome: PairOutcome;
}

/**
 * This function compares the times of the head with the times of the base. The base has the children of its two arms.
 * - An A/A ratio outside the limit gives no read, because then the runner alone makes a difference as large as the limit.
 * - A ratio over the limit blocks only when the rank test also shows a slower head. The limit comes from the noise of many
 *   runners, and one runner can have much more noise than they have.
 * - A ratio within the limit passes only when the rank test shows that the head is not `finds` times slower.
 * - Between these two, the job cannot decide. With no limit (`null`), the times decide nothing.
 */
export function ratioOutcome({ head, base, aa }: ArmTimes, limits: PairLimit | null): RatioRead {
  const both = [...base, ...aa];
  const ratio = median(head) / median(both);
  const same = median(aa) / median(base);
  const { p, slower } = rankTest(head, both);
  const outcome = (): PairOutcome => {
    if (limits === null) return "pass";
    if (Math.max(same, 1 / same) > limits.limit) return "no read";
    if (ratio > limits.limit) return slower && p <= BLOCK_P ? "block" : "no read";
    const slowed = rankTest(head.map((time) => time / limits.finds), both);
    return !slowed.slower && slowed.p <= PASS_P ? "pass" : "no read";
  };
  return { ratio, aa: same, p, outcome: outcome() };
}

const rounded = (value: number | null, digits = 5): number | null => (value === null ? null : Number(value.toFixed(digits)));
const middle = (rows: readonly PairCount[]): number | null => (rows.length === 0 ? null : median(rows.map(planShareOf)));

/**
 * This function reads one job. The limit is the largest ratio of the p99 for the case of the job. With the limit `null`, the
 * job at the default bound reads the other rules, and the gate tells that the limit is absent.
 */
export function pairOf(job: PairJob, limits: PairLimit | null): PairRead {
  const all = job.rounds.flatMap((round) => round.children);
  const bound = all.length === 0 ? DEFAULT_BOUND : boundOf(all[0]!.count);
  const plan = planOfBound(bound);
  const states = job.rounds.map(roundState);
  const steady = job.rounds.filter((_, index) => states[index] === "steady").flatMap((round) => round.children);
  const of = (id: string): PairCount[] => steady.filter((child) => child.id === id).map((child) => child.count);
  const head = of(HEAD_ARM);
  const base = steady.filter(isBase).map((child) => child.count);
  const aborts = abortsOf(all.filter((child) => child.id === HEAD_ARM).map((child) => child.count)) + (job.droppedAborts ?? 0);
  const failed = job.failed ?? [];
  const failedHead = failed.filter((id) => id === HEAD_ARM).length;
  const failedBase = failed.length - failedHead;
  // One failed child does not decide, so a pass tells it
  const dropped = failed.length === 0 ? "" : `. The job dropped a step for each failed child: ${failedHead} of the head and ${failedBase} of the base`;
  const headShare = middle(head);
  const baseShare = middle(base);
  // The writes that are in flight at the end of the load complete after it, in each arm
  const margin = head.length === 0 ? 0 : (bound * parseTenantCase(job.case).processes) / median(head.map((row) => row.planned));
  const floor = base.length < PAIR_CONTROLS || !Number.isFinite(margin) ? null : noiseFloor(base.map(planShareOf), { k: 3, minimum: PAIR_CONTROLS, margin });
  const times: ArmTimes = { head: head.map((row) => row.p99Ms), base: of(BASE_ARM).map((row) => row.p99Ms), aa: of(AA_ARM).map((row) => row.p99Ms) };
  const p99 = bound === DEFAULT_BOUND && head.length >= plan.need ? ratioOutcome(times, limits) : null;
  const read = (outcome: PairOutcome, words: string, noRead: PairNoRead | null = null): PairRead => ({
    file: job.file,
    case: job.case,
    cpu: job.cpu,
    at: job.at,
    source: job.source,
    bound,
    steady: head.length,
    rounds: job.rounds.length,
    aborts,
    headShare: rounded(headShare),
    baseShare: rounded(baseShare),
    floor: rounded(floor),
    ratio: rounded(p99?.ratio ?? null, 3),
    aa: rounded(p99?.aa ?? null, 3),
    p: rounded(p99?.p ?? null),
    outcome,
    noRead,
    note: `${job.case} at ${bound} writes in flight on ${job.cpu}: ${words}${outcome === "pass" ? dropped : ""}`,
  });
  if (!(bound >= PAIR_BOUNDS.least && bound <= PAIR_BOUNDS.most)) throw new RangeError(`${job.file}: the rules hold for ${PAIR_BOUNDS.least} to ${PAIR_BOUNDS.most} writes in flight, not ${bound}`);
  // An abort needs no steady disk: no child of the records has one, also on a slow disk
  if (aborts > 0) return read("block", `${aborts} transactions of the head aborted, and the limit is 0`);
  // A failed write needs no steady disk either. Each child of the base in the job then shows that the runner is not the cause
  const failedWrites = all.filter((child) => child.id === HEAD_ARM && child.count.driverHeld && child.count.failures > 0).length;
  if (failedWrites > 0 && all.filter(isBase).every((child) => child.count.failures === 0)) return read("block", `a write failed in ${failedWrites} children of the head and in no child of the base`);
  // The children of the base have the store that the change does not touch. When they fail too, the runner can be the cause
  if (failedHead >= FAILED_CHILDREN && failedBase === 0) return read("block", `${failedHead} children of the head stopped with an error or took longer than their cap, and no child of the base did`);
  if (failedHead >= FAILED_CHILDREN) return read("no read", `no read: the children of this runner. ${failedHead} children of the head and ${failedBase} of the base stopped with an error or took longer than their cap`, "child");
  if (head.length < plan.need && job.rounds.length < plan.first) {
    const why = failedBase >= FAILED_CHILDREN ? "child" : "time";
    return read("no read", `no read: the ${why === "child" ? "children" : "time"} of this runner. The job ended after ${job.rounds.length} rounds, ${head.length} of them count, and the job needs ${plan.need}. ${failedBase} children of the base stopped with an error or took longer than their cap`, why);
  }
  if (head.length < plan.need) {
    const slow = states.filter((state) => state === "disk").length;
    const late = states.filter((state) => state === "driver").length;
    const why = slow >= late ? "disk" : "driver";
    return read("no read", `no read: the ${why} of this runner. ${head.length} of ${job.rounds.length} rounds count, and the job needs ${plan.need}. In ${slow} rounds a sync of the journal took more than ${DISK_LIMIT_MS} ms, and in ${late} rounds a driver was late`, why);
  }
  const failing = head.filter((row) => row.failures > 0).length;
  if (failing > 0 && base.every((row) => row.failures === 0)) return read("block", `a write failed in ${failing} children of the head and in no child of the base`);
  const poor = head.filter((row) => readingOf([row]).outcome !== "provisional pass").length;
  const poorBase = base.filter((row) => readingOf([row]).outcome !== "provisional pass").length;
  // A base that fails too is not a fault of the change. When it is the store of main, the nightly goes red, because it has no read
  if (poor * 2 > head.length && poorBase * 2 > base.length) return read("no read", `no read: the noise of this runner. ${poor} of ${head.length} children of the head and ${poorBase} of ${base.length} children of the base fail the absolute reading of a rung`, "noise");
  if (poor * 2 > head.length) return read("block", `${poor} of ${head.length} children of the head fail the absolute reading of a rung, on a steady disk`);
  if (headShare === null || baseShare === null || floor === null) throw new RangeError(`${job.file}: ${base.length} children of the base, and the noise floor needs ${PAIR_CONTROLS}`);
  if (floor > PAIR_NOISE_LIMIT) return read("no read", `no read: the noise of this runner. The noise floor of the base is ${floor.toFixed(4)} of the plan, over ${PAIR_NOISE_LIMIT}`, "noise");
  const shares = `the share of the plan is ${headShare.toFixed(4)} against ${baseShare.toFixed(4)} for the base, with a noise floor of ${floor.toFixed(4)}`;
  if (baseShare - headShare > floor) return read("block", `0 aborts, but ${shares}`);
  if (p99 === null) return read("pass", `0 aborts, and ${shares}`);
  const words = `the p99 of the head is ${p99.ratio.toFixed(3)} times the p99 of the base over ${head.length} steady rounds, the A/A arm is ${p99.aa.toFixed(3)}, the limit is ${limits?.limit ?? "absent"}, and the p of the rank test is ${p99.p.toFixed(4)}`;
  if (p99.outcome === "no read") return read("no read", `no read: the noise of this runner. In this job ${words}`, "noise");
  return read(p99.outcome, p99.outcome === "block" ? words : `0 aborts, ${shares}, and ${words}`);
}

/**
 * This function gives the count of the rounds of the next step of a job, or 0 when the job ends. A job ends when it has the
 * steady rounds that it needs, at its most rounds, and when the rounds that are left cannot give the steady rounds. A job
 * whose noise gave no read (`noisy`) goes on to its most rounds. It then reads two times and not after each step, because
 * each look at the same data is one more chance for a false block.
 */
export function nextRounds(rounds: readonly PairRound[], plan: RoundPlan, step: number, noisy = false): number {
  const steady = rounds.filter((round) => roundState(round) === "steady").length;
  if (rounds.length < plan.first) return Math.min(step, plan.first - rounds.length);
  const left = plan.most - rounds.length;
  return (steady >= plan.need && !noisy) || steady + left < plan.need ? 0 : Math.min(step, left);
}
