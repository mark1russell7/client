/**
 * The power of the gate row of the partition store: how often a limit blocks two equal stores, and which slowdown it finds.
 * The noise comes from records of one store in CI. A simulation draws the children of a job from that noise, multiplies the
 * times of the head by a slowdown, and uses the rule of the gate, `ratioOutcome`, on them.
 */

import { readFileSync } from "node:fs";
import { random, type Random } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { DISK_LIMIT_MS, HEAD_ARM, P99_PLAN, PARTITION_GATE_CASES, boundOf, DEFAULT_BOUND, ratioOutcome, roundState, type PairJob } from "./partition-pairs.js";
import type { PartitionLimit } from "./partition-limits.js";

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
export const POWER_RULE = `The limit is the smallest multiple of ${STEP} over 1 that blocks at most ${FALSE_BLOCKS} of ${TRIALS} simulated jobs with two equal stores. The gate finds a slowdown when at least ${FOUND} of the simulated jobs block. The noise is the p99 of each child of a round that counts, over the median of the other children of its job.`;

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

/** This function gives the share of simulated jobs that block at one limit, when the head is `slowdown` times as slow as the base. */
export function blockShare(noise: readonly number[], limit: number, slowdown: number, seed: Random, trials = TRIALS): number {
  const draw = (factor = 1): number[] => Array.from({ length: P99_PLAN.need }, () => factor * Math.exp(seed.pick(noise)));
  let blocks = 0;
  for (let trial = 0; trial < trials; trial++) if (ratioOutcome({ head: draw(slowdown), base: draw(), aa: draw() }, limit).outcome === "block") blocks++;
  return blocks / trials;
}

const step = (index: number): number => Number((1 + index * STEP).toFixed(2));

/** This function gives the limit of one case by `POWER_RULE`, or null when the records have too few children. */
export function limitFrom(groups: readonly NoiseGroup[], name: string, trials = TRIALS): PartitionLimit | null {
  const noise = residuals(groups, name);
  if (noise.length < LEAST_CHILDREN) return null;
  const seed = random(`partition-power/${name}`);
  for (let index = 1; index <= 20; index++) {
    const limit = step(index);
    const falseBlocks = blockShare(noise, limit, 1, seed.fork(`limit ${limit}`), trials);
    if (falseBlocks > FALSE_BLOCKS) continue;
    let more = index + 1;
    while (blockShare(noise, limit, step(more), seed.fork(`limit ${limit} slowdown ${step(more)}`), trials) < FOUND) more++;
    return { limit, finds: step(more), falseBlocks: Number(falseBlocks.toFixed(5)), children: noise.length };
  }
  return null;
}

/** This function gives the limit of each case of the gate row. */
export const limitsFrom = (groups: readonly NoiseGroup[], trials = TRIALS): Record<string, PartitionLimit | null> =>
  Object.fromEntries(PARTITION_GATE_CASES.map((name) => [name, limitFrom(groups, name, trials)]));
