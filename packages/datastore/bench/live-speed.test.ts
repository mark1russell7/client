/**
 * The tests of the delay gate and of the capacity laws of live queries. The records are made up, and no test here reads a
 * clock. The last test opens real queries over HTTP, and it checks only that each write has a delay.
 */

import { afterAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { gateRecordOutcome } from "@mark1russell7/rigor-bench";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { LiveMessage } from "../src/contract/live/format.js";
import { LIVE_STRATEGIES, type LiveStrategy, type LiveStrategyName } from "../src/contract/live/reader.js";
import { memoryLiveSource } from "../src/contract/live/source.js";
import { CASES, GATE_RUNG, isTop, LIMIT_MS, parseCase, rateOf, RUNGS, slowReason, TOP_RUNGS, writesFor, writesOf, type CaseKind } from "./live-cases.js";
import { machineMs, openQueries, registryOf, serve, slowed } from "./live-rig.js";
import { delayRecordCases, delayVerdict, lawData, LAWS, liveLaw, type ChildValues, type LiveJob } from "./live-speed.js";
import { runGate } from "./run-gate.js";
import { dataFaults, lawLines, MIN_JOBS, rungValues } from "./runs.js";

type Values = (id: string, spread: number) => ChildValues;

/** This function gives the jobs of a run whose children have the values `of`, with a spread of 4 percent. */
const runOf = (kind: CaseKind, of: Values, count = MIN_JOBS): LiveJob[] =>
  Array.from({ length: count }, (_, job) => ({
    job: String(job + 1),
    env: { cpu: "made-up", node: "24.0.0" },
    skipped: [],
    records: CASES[kind].map((id, index) => ({ case: id, round: job, first: "a", a: 1, b: 1, fields: { a: { extra: of(id, 1 + ((job + index) % 5) / 100) }, b: { extra: of(id, 1 + ((job + index + 2) % 5) / 100) } } }) as unknown as LiveJob["records"][number]),
  }));

/** The 40 writes of a child with the delay `ms`, and `late` of them with a delay of 3 s. */
const delays = (ms: number, late = 0): number[] => Array.from({ length: 40 }, (_, n) => (n < late ? 3_000 : ms + n));
const gateRun = (of: (strategy: LiveStrategyName) => readonly number[], count?: number): LiveJob[] => runOf("gate", (id) => ({ delays: of(parseCase(id).strategy), cpuMsPerSecond: 1, bytes: 1 }), count);

describe("the delay gate", () => {
  it("passes when the p99 of each strategy is in the limit", () => {
    const verdict = delayVerdict(gateRun(() => delays(100)));
    expect(verdict).toMatchObject({ outcome: "pass", reasons: [] });
    expect(verdict.readings.map(({ writes, high }) => [writes, high <= LIMIT_MS])).toEqual(LIVE_STRATEGIES.map(() => [400, true]));
  });

  it("blocks one strategy with a p99 past the limit, also when its median is small", () => {
    // 2 late writes of 40 are 5 percent, so the median does not show them and the p99 does
    const verdict = delayVerdict(gateRun((strategy) => delays(5, strategy === "long-poll" ? 2 : 0)));
    expect(verdict.outcome).toBe("block");
    expect(verdict.reasons).toHaveLength(1);
    expect(verdict.reasons[0]).toMatch(/^long-poll-100000-100: p99 3000\.0 ms/u);
  });

  it("gives no read when the interval of the p99 holds the limit", () => {
    // 5 late writes of 400 are 1.25 percent, so the data does not tell on which side the p99 is
    const jobs = gateRun(() => delays(5));
    const [first, ...others] = jobs[0]!.records;
    const some = (count: number) => ({ extra: { delays: delays(5, count), cpuMsPerSecond: 1, bytes: 1 } });
    const late = { ...first!, fields: { a: some(3), b: some(2) } };
    expect(delayVerdict([{ ...jobs[0]!, records: [late, ...others] }, ...jobs.slice(1)])).toMatchObject({ outcome: "no read", readings: [{ outcome: "no read" }, { outcome: "pass" }, { outcome: "pass" }, { outcome: "pass" }, { outcome: "pass" }] });
  });

  it("gives no pass for too little data, and blocks a child over its time limit", () => {
    const jobs = gateRun(() => delays(5));
    expect(delayVerdict(jobs.slice(1)).outcome).toBe("no read");
    expect(delayVerdict([{ ...jobs[0]!, records: jobs[0]!.records.slice(1) }, ...jobs.slice(1)])).toMatchObject({ outcome: "no read", reasons: ["no record of local-100000-100 (job 1)"] });
    expect(delayVerdict([{ ...jobs[0]!, skipped: [{ case: "poll-100000-100", reason: "took more than 120000 ms" }] }, ...jobs.slice(1)]).outcome).toBe("block");
  });
});

describe("the gate record of the delay gate", () => {
  const [first, ...others] = gateRun(() => delays(5));
  const late = [{ ...first!, skipped: [{ case: "poll-100000-100", reason: "took more than 120000 ms" }] }, ...others];

  it.each([
    ["a pass", gateRun(() => delays(100)), "pass"],
    ["one late strategy", gateRun((strategy) => delays(5, strategy === "long-poll" ? 2 : 0)), "block"],
    ["a child over its time limit", late, "block"],
    ["too few jobs", others, "no read"],
  ])("has the outcome of the gate for %s", (_name, jobs, outcome) => {
    const speed = delayVerdict(jobs);
    expect([speed.outcome, gateRecordOutcome(delayRecordCases(speed))]).toEqual([outcome, outcome]);
  });

  it.each([
    ["a pass", gateRun(() => delays(100)), "pass", 0],
    ["a block", gateRun((strategy) => delays(5, strategy === "long-poll" ? 2 : 0)), "block", 1],
    ["a no read", others, "no read", 1],
  ])("is written by the command for %s", (_name, jobs, outcome, status) => {
    expect(runGate("bench/live-gate.ts", "live-query-delay", jobs, "--kind", "gate")).toMatchObject({ status, record: { outcome, enforced: true } });
  });
});

describe("the capacity laws of live queries", () => {
  const run = { url: "https://localhost/test", commit: "0".repeat(40), date: "2026-01-01T00:00:00Z" };
  /** The made-up costs: each has a part for the open queries and a part for each change that a query gets. */
  const jobs = runOf("laws", (id, spread) => {
    const { rung, open } = parseCase(id);
    const sent = rateOf(rung) * open;
    return { delays: [(4 + sent / 200) * spread], cpuMsPerSecond: (0.5 + open * 0.01 + sent * 0.05) * spread, bytes: (200_000 + open * 45_000) * spread };
  });

  it("gives each law an interval at each rung, up to 100,000,000 changes a day", () => {
    for (const item of LAWS.filter(({ strategy }) => strategy === "websocket")) {
      const made = liveLaw(item, jobs, run);
      if ("problems" in made) throw new Error(made.problems.join(" "));
      expect(made.law.id).toBe(`client/live-query/websocket/${item.measure}-by-${item.variable}`);
      const values = rungValues(made.law);
      expect(values.at(-1)!.load).toBe(item.variable === "changes" ? rateOf(100_000_000) : 1_000);
      const rungs = item.variable === "changes" ? RUNGS.length + TOP_RUNGS.length : RUNGS.length;
      expect(values).toHaveLength(rungs);
      for (const { value, low, high } of values) expect(low <= value && value <= high && low > 0).toBe(true);
      expect(lawLines(made.law)).toHaveLength(rungs + 1);
    }
  }, 60_000);

  /** This function makes the last job skip a case, as `freshRun` does. */
  const skips = (id: string, reason: string): LiveJob[] =>
    jobs.map((job, index) => (index < jobs.length - 1 ? job : { ...job, records: job.records.filter((record) => record.case !== id), skipped: [{ case: id, reason }] }));

  it("leaves a top rung out of each job when one computer is too slow for it, and keeps the reason", () => {
    const id = "websocket-100000000-100";
    const data = lawData(skips(id, "a write was 1001 ms late"));
    expect(data.unrun).toEqual([{ case: id, reasons: ["job 5: a write was 1001 ms late"] }]);
    expect(data.cases).toEqual(CASES.laws.filter((other) => other !== id));
    expect(dataFaults(data.cases, data.jobs)).toBeUndefined();
    const made = liveLaw(LAWS.find(({ strategy, measure, variable }) => strategy === "websocket" && measure === "cpu" && variable === "changes")!, data.jobs, run);
    if ("problems" in made) throw new Error(made.problems.join(" "));
    expect(rungValues(made.law).at(-1)!.load).toBe(rateOf(10_000_000));
  }, 60_000);

  it.each(["websocket-1000000-100", "websocket-100000000-100"])("still fails for a child over its time limit: %s", (id) => {
    const { cases, jobs: ran, unrun } = lawData(skips(id, "took more than 120000 ms"));
    expect(unrun).toEqual([]);
    expect(dataFaults(cases, ran)).toMatchObject({ outcome: "block" });
  });

  it("still fails for a skip of a different rung", () => {
    const { unrun, cases, jobs: ran } = lawData(skips("websocket-1000000-100", "a write was 1001 ms late"));
    expect(unrun).toEqual([]);
    expect(dataFaults(cases, ran)).toBeDefined();
  });

  it("has four laws for each strategy, and refuses a record with no values", () => {
    expect(LAWS).toHaveLength(LIVE_STRATEGIES.length * 4);
    const bare = jobs.map((job) => ({ ...job, records: job.records.map(({ fields: _fields, ...record }) => record) }));
    expect(() => liveLaw(LAWS[0]!, bare, run)).toThrow("did not give its values");
  });
});

describe("the cases", () => {
  it("gives the same writes for a case, at the rate of its rung", () => {
    const id = CASES.gate[0]!;
    const made = writesFor(id, writesOf(GATE_RUNG, 33));
    expect(made.writes).toHaveLength(39);
    expect(39 / (made.windowMs / 1_000)).toBeCloseTo(100_000 / 86_400);
    expect(canonicalHash(writesFor(id, 39))).toBe(canonicalHash(made));
    expect(made.writes.every(({ at }, n) => at < made.windowMs && at >= (made.writes[n - 1]?.at ?? 0))).toBe(true);
  });

  it("has the two top rungs for each strategy, and not in the gate", () => {
    expect(CASES.laws.filter(isTop)).toEqual(LIVE_STRATEGIES.flatMap((strategy) => [`${strategy}-10000000-100`, `${strategy}-100000000-100`]));
    expect(CASES.gate.filter(isTop)).toEqual([]);
  });

  it("skips only a slow computer: a lost write and a second session are an error at each rung", () => {
    const top = `websocket-${TOP_RUNGS[0]}-100`;
    const usual = `websocket-${GATE_RUNG}-100`;
    const late = [...delays(20), ...Array.from({ length: 20 }, () => LIMIT_MS + 500)];
    for (const id of [top, usual]) {
      expect(slowReason(id, { delays: delays(20), sessions: 100 })).toBeUndefined();
      expect(() => slowReason(id, { delays: [...delays(20), null], sessions: 100 })).toThrow("1 of 41 writes did not get to each query");
      expect(() => slowReason(id, { delays: [null], sessions: 100 })).toThrow("1 of 1 writes");
      expect(() => slowReason(id, { delays: late, sessions: 101 })).toThrow("100 queries opened 101 sessions");
    }
    // A queue that grows leaves writes on their way at the end
    expect(slowReason(top, { delays: [...late, null], sessions: 100 })).toContain("is 1500 ms, so the messages wait in a queue");
    expect(slowReason(usual, { delays: late, sessions: 100 })).toBeUndefined();
  });

  it("refuses an unknown case", () => {
    expect(() => parseCase("poll-7-7")).toThrow("no case poll-7-7");
  });
});

describe("the rig", () => {
  const ends: (() => void)[] = [];
  afterAll(() => ends.forEach((end) => end()));

  it("makes each message of the flip test late by the same time, also when the next message comes before the end of the delay", async () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const every: LiveStrategy = {
      name: "every 800 ms",
      async *open(since = 0) {
        for (let n = 1; n <= 40; n++) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          yield { type: "caught-up", since: since + n } as unknown as LiveMessage;
        }
        throw new Error("the end of the network");
      },
    };
    const delaysMs: number[] = [];
    const start = Date.now();
    const read = async (): Promise<void> => {
      for await (const _ of slowed(every, 1_200).open(0, new AbortController().signal)) delaysMs.push(Date.now() - start - 800 * (delaysMs.length + 1));
    };
    const end = expect(read()).rejects.toThrow("the end of the network");
    await vi.runAllTimersAsync();
    await end;
    expect(delaysMs).toEqual(Array.from({ length: 40 }, () => 1_200));
  });

  it("gives the delay of each write, and no delay for a write that a query did not get", async () => {
    const source = memoryLiveSource();
    const { port, close } = await serve("http-stream", registryOf(source));
    ends.push(close);
    const queries = openQueries("http-stream", { port }, 3);
    await queries.ready;
    const writtenAt = [1, 2].map((n) => {
      const at = machineMs();
      source.write({ type: "set", id: "a", values: { n } });
      return at;
    });
    await expect.poll(() => queries.delays(writtenAt).includes(null)).toBe(false);
    expect(queries.delays(writtenAt).every((delay) => delay! > 0)).toBe(true);
    expect(queries.delays([...writtenAt, 0]).at(-1)).toBeNull();
    expect(queries.sessions()).toBe(3);
  });
});
