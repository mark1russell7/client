/**
 * The jobs of the tests of the gate row, made from the children of real jobs in CI (`partition-records.json`). A job here has
 * the times, the syncs of the journal and the shares of real children of one CPU model. Only their order in a job is new.
 */

import { AA_ARM, BASE_ARM, HEAD_ARM, steadyDisk, type PairChild, type PairCount, type PairJob, type PairRound } from "./partition-pairs.js";
import { oldJobs, type OldJob } from "./partition-power.js";

const records = oldJobs(new URL("partition-records.json", import.meta.url));

/** A CPU model with a steady disk in 38 of its 39 children, and a model with a slow disk in 25 of its 30 children. */
export const FAST_CPU = "AMD EPYC 7763 64-Core Processor";
export const SLOW_CPU = "AMD EPYC 9V74 80-Core Processor";

const PLANNED = 4000;

type OldChild = OldJob["children"][number];

const countOf = (name: string, [, p99Ms, msPerSync, share]: OldChild): PairCount => ({
  case: name,
  planned: PLANNED,
  unsent: 0,
  unfinished: 0,
  failures: 0,
  writesPerSecond: (share * PLANNED) / 20,
  p99Ms,
  transactionsAborted: 0,
  driverHeld: true,
  journal: { syncsPerSecond: 0, msPerSync },
});

/** This function gives the real children of the arm `partition` of one case on one CPU model, in the order of the records. */
export const realChildren = (name: string, cpu: string): PairCount[] =>
  records.filter((job) => job.case === name && job.cpu === cpu).flatMap((job) => job.children.filter(([arm]) => arm === "partition").map((child) => countOf(name, child)));

/** The options of a job of a test. */
export interface RealJobOptions {
  readonly case?: string;
  readonly cpu?: string;
  readonly rounds?: number;
  /** The change of each child, from its arm, its round and its real count. */
  readonly change?: (id: string, round: number, count: PairCount) => Partial<PairCount>;
  readonly job?: Partial<PairJob>;
}

/** This function gives one job of the gate row from real children. The arms take the children in turn. */
export function realJob({ case: name = "200-p2", cpu = FAST_CPU, rounds = 12, change = () => ({}), job = {} }: RealJobOptions = {}): PairJob {
  // One child of the fast model has a slow sync. A test adds a slow disk by hand, so the job of the fast model has steady children only.
  const children = realChildren(name, cpu).filter((count) => cpu === SLOW_CPU || steadyDisk(count));
  const ids = [BASE_ARM, HEAD_ARM, AA_ARM];
  const all = Array.from({ length: rounds }, (_, round): PairRound => ({
    round,
    children: ids.map((id, index): PairChild => {
      const count = children[(round * 3 + ((index + round) % 3)) % children.length]!;
      return { id, count: { ...count, ...change(id, round, count) } };
    }),
  }));
  return { file: "job.json", case: name, cpu, at: "2026-12-28T04:00:00.000Z", source: "base commit", rounds: all, ...job };
}

/** This function gives the change that makes the head slower. */
export const slower = (factor: number) => (id: string, _: number, count: PairCount): Partial<PairCount> => (id === HEAD_ARM ? { p99Ms: count.p99Ms * factor } : {});
