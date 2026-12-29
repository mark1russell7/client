/**
 * The power of the gate row of the partition store: how often a limit blocks two equal stores, and which slowdown it finds.
 * The noise comes from records of one store in CI. A simulation draws the children of a job from that noise, multiplies the
 * times of the head by a slowdown, and uses the rule of the gate, `ratioOutcome`, on them.
 */

import { readFileSync } from "node:fs";
import { random, type Random } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { BLOCK_P, DISK_LIMIT_MS, HEAD_ARM, P99_PLAN, PARTITION_GATE_CASES, boundOf, DEFAULT_BOUND, ratioOutcome, roundState, type PairCount, type PairJob } from "./partition-pairs.js";
import type { PartitionLimit } from "./partition-limits.js";
import { WINDOW_MS } from "./tenant-cases.js";

/** The largest share of the jobs with two equal stores that a limit can block. */
export const FALSE_BLOCKS = 0.0002;

/** The share of the jobs that must block before the gate finds a slowdown. */
export const FOUND = 0.95;

/** The jobs of one simulation, and the step between two limits or two slowdowns. */
export const TRIALS = 50_000;
const STEP = 0.05;

/** The fewest children that give the noise of one case. */
export const LEAST_CHILDREN = 60;

/** The rule of the limits in words, for the file. */
export const POWER_RULE = `The limit is a multiple of ${STEP} over 1 that blocks at most ${FALSE_BLOCKS} of ${TRIALS} simulated jobs with two equal stores. Of these limits, it is the one that finds the smallest slowdown. The gate finds a slowdown when at least ${FOUND} of the simulated jobs block. A block also needs a p of at most ${BLOCK_P} in the rank test of the job. A job whose noise gives no read in 12 rounds reads 24 rounds. The noise is the p99 of each child of a round that counts, over the median of the other children of its job.`;

/** The children of one store in one job on a steady disk. */
export interface NoiseGroup {
  readonly case: string;
  readonly p99s: readonly number[];
}

/** One job of `partition-records.json`. Each child is its arm, its p99 in ms, its sync of the journal in ms and its share of the plan. */
export interface OldJob {
  readonly run: string;
  readonly job: string;
  readonly case: string;
  readonly cpu: string;
  readonly children: readonly (readonly [arm: string, p99Ms: number, msPerSync: number, share: number])[];
}

/** This function reads the file of the jobs from before the pair of head and base. */
export const oldJobs = (path: string | URL): readonly OldJob[] => (JSON.parse(readFileSync(path, "utf8")) as { jobs: readonly OldJob[] }).jobs;

/** One recorded child: its arm, its p99 in ms, its sync of the journal in ms and its share of the plan. */
export type RecordedChild = OldJob["children"][number];

const PLANNED = 4000;

/** This function gives a child of the records as the count of a job. Each child of the records has no abort, no failure and no late driver. */
export const countOf = (name: string, [, p99Ms, msPerSync, share]: RecordedChild): PairCount => ({
  case: name,
  planned: PLANNED,
  unsent: 0,
  unfinished: 0,
  failures: 0,
  writesPerSecond: (share * PLANNED) / (WINDOW_MS / 1000),
  p99Ms,
  transactionsAborted: 0,
  driverHeld: true,
  journal: { syncsPerSecond: 0, msPerSync },
});

/** This function reads the jobs of the pair of head and base in the file of the records. Their two arms have one source. */
export const pairJobs = (path: string | URL): PairJob[] =>
  (JSON.parse(readFileSync(path, "utf8")) as { pairs: readonly { run: string; job: string; at: string; case: string; cpu: string; rounds: readonly (readonly RecordedChild[])[] }[] }).pairs.map((job) => ({
    file: `${job.run}/${job.job}`,
    case: job.case,
    cpu: job.cpu,
    at: job.at,
    source: "same source",
    rounds: job.rounds.map((children, round) => ({ round, children: children.map((child) => ({ id: child[0], count: countOf(job.case, child) })) })),
  }));

/** The children of one round of an old job: the arm `partition` one time and the arm `control` three times. */
export const OLD_ROUND = 4;

/**
 * This function gives the noise of the old jobs. A round counts when the disk was steady for its three children of the control.
 * The child of the store then counts also when its own sync is slow, as the head does in the gate. So the noise has the
 * children that one slow moment of the disk makes slow between two fast children.
 */
export const oldNoise = (jobs: readonly OldJob[]): NoiseGroup[] =>
  jobs.map((job) => {
    const rounds = Array.from({ length: job.children.length / OLD_ROUND }, (_, round) => job.children.slice(round * OLD_ROUND, (round + 1) * OLD_ROUND));
    const steady = rounds.filter((round) => round.every(([arm, , sync]) => arm === "partition" || sync <= DISK_LIMIT_MS));
    return { case: job.case, p99s: steady.flat().filter(([arm]) => arm === "partition").map(([, p99Ms]) => p99Ms) };
  });

/** This function gives the noise of the jobs of the gate row. The head joins the noise only when it has the source of the base. */
export const pairNoise = (jobs: readonly PairJob[]): NoiseGroup[] =>
  jobs.map((job) => ({
    case: job.case,
    p99s: job.rounds
      .filter((round) => roundState(round) === "steady")
      .flatMap((round) => round.children)
      .filter((child) => boundOf(child.count) === DEFAULT_BOUND && (child.id !== HEAD_ARM || job.source === "same source"))
      .map((child) => child.count.p99Ms),
  }));

/**
 * This function gives the factor that takes the spread of the reference out of a residual. The median of `others` children has
 * the variance 1, 1/2 or approximately 1.57 / others of one child of a normal law.
 */
const referenceFactor = (others: number): number => 1 / Math.sqrt(1 + (others <= 2 ? 1 : Math.PI / 2) / others);

/**
 * This function gives the noise of one case: the logarithm of each p99 over the median of the other children of its group.
 * The child itself is not in its reference. In a group of three, the median is one of the three, so one third of the noise
 * is exactly 0 with that reference, and the simulation then finds slowdowns that the gate does not find.
 */
export function residuals(groups: readonly NoiseGroup[], name: string): number[] {
  return groups
    .filter((group) => group.case === name && group.p99s.length >= 2)
    .flatMap(({ p99s }) => {
      const factor = referenceFactor(p99s.length - 1);
      return p99s.map((value, index) => Math.log(value / median(p99s.toSpliced(index, 1))) * factor);
    });
}

/**
 * This function gives the share of simulated jobs that block at one limit, when the head is `slowdown` times as slow as the
 * base. A simulated job reads 12 rounds. When their noise gives no read, it reads 24 rounds, as the job in CI does.
 */
export function blockShare(noise: readonly number[], limit: number, slowdown: number, seed: Random, trials = TRIALS): number {
  // Two draws can take the same value of the records. The small change makes them differ, because two times of real children differ
  const draw = (count: number, factor = 1): number[] => Array.from({ length: count }, () => factor * Math.exp(seed.pick(noise)) * (1 + seed.next() * 1e-9));
  const limits = { limit, finds: Math.max(limit, slowdown) };
  const more = P99_PLAN.most - P99_PLAN.first;
  let blocks = 0;
  for (let trial = 0; trial < trials; trial++) {
    const first = { head: draw(P99_PLAN.first, slowdown), base: draw(P99_PLAN.first), aa: draw(P99_PLAN.first) };
    let { outcome } = ratioOutcome(first, limits);
    if (outcome === "no read") ({ outcome } = ratioOutcome({ head: [...first.head, ...draw(more, slowdown)], base: [...first.base, ...draw(more)], aa: [...first.aa, ...draw(more)] }, limits));
    if (outcome === "block") blocks++;
  }
  return blocks / trials;
}

const step = (index: number): number => Number((1 + index * STEP).toFixed(2));

/** The largest limit and the largest slowdown of the search. A gate that finds only a larger slowdown has no use. */
const LARGEST = 2;

/** This function gives the limit of one case by `POWER_RULE`, or null when the records have too few children or too much noise. */
export function limitFrom(groups: readonly NoiseGroup[], name: string, trials = TRIALS): PartitionLimit | null {
  const noise = residuals(groups, name);
  if (noise.length < LEAST_CHILDREN) return null;
  const seed = random(`partition-power/${name}`);
  let best: PartitionLimit | null = null;
  // A limit finds only a slowdown over the limit, so the search ends when the next limit cannot find a smaller one
  for (let index = 1; step(index + 1) < (best?.finds ?? LARGEST); index++) {
    const limit = step(index);
    const falseBlocks = blockShare(noise, limit, 1, seed.fork(`limit ${limit}`), trials);
    if (falseBlocks > FALSE_BLOCKS) continue;
    const most = best?.finds ?? LARGEST + STEP;
    for (let more = index + 1; step(more) < most; more++) {
      const finds = step(more);
      if (blockShare(noise, limit, finds, seed.fork(`limit ${limit} slowdown ${finds}`), trials) < FOUND) continue;
      best = { limit, finds, falseBlocks: Number(falseBlocks.toFixed(5)), children: noise.length };
      break;
    }
  }
  return best;
}

/** This function gives the limit of each case of the gate row. */
export const limitsFrom = (groups: readonly NoiseGroup[], trials = TRIALS): Record<string, PartitionLimit | null> =>
  Object.fromEntries(PARTITION_GATE_CASES.map((name) => [name, limitFrom(groups, name, trials)]));
