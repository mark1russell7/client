/**
 * The speed gate of `highways.route`: the time of a call against the time of the plain function of the library, on the
 * same graph. The verdict, the A/A noise and the second read come from `@mark1russell7/rigor-bench`.
 *
 * - The arms share one process, and their order turns each round. A ratio in one process has little noise, so the gate runs
 *   with the tests.
 * - The arm `aa` is the plain function again. Its difference from `plain` is the noise of the computer.
 * - The harness has timed rounds for plain functions only, and a call gives a promise. Thus this file has the loop of the rounds.
 */

import { armOrder, gateOf, limitVerdict, readTwice, type Gate, type LimitVerdict, type PairedTime } from "@mark1russell7/rigor-bench";

/** The largest ratio of a call over the plain function. A call that routes the graph two times is above it. */
export const LIMIT = 1.5;
/** The rounds of the first read. The order of three arms needs a multiple of 6. */
export const ROUNDS = 18;
/** The least time of one batch of the plain function, in milliseconds. */
const BATCH_MS = 4;
/** The time of the warm-up of each arm, in milliseconds. */
const WARM_MS = 250;

/** One arm: one route of the graph of a case. */
export type Route = () => unknown;

/** The arms of one case. */
export interface RouteCase {
  readonly name: string;
  /** The plain function of the library. */
  readonly plain: Route;
  /** The call of the procedure. */
  readonly call: Route;
}

/** One read of the gate. */
export interface RouteRead {
  readonly gate: Gate;
  readonly verdict: LimitVerdict;
}

/** This function gives the time of `calls` routes one after the other, in milliseconds. */
async function timeOf(route: Route, calls: number): Promise<number> {
  const start = performance.now();
  for (let i = 0; i < calls; i += 1) await route();
  return performance.now() - start;
}

/** This function warms an arm, and gives the time of one route at the end of the warm-up. */
async function warm(route: Route): Promise<number> {
  const end = performance.now() + WARM_MS;
  let last = await timeOf(route, 1);
  while (performance.now() < end) last = await timeOf(route, 1);
  return last;
}

/** This function times the rounds of one case: the call against the plain function, and the plain function against itself. */
async function roundsOf({ name, plain, call }: RouteCase, rounds: number): Promise<{ readonly call: PairedTime[]; readonly aa: PairedTime[] }> {
  const arms = { plain, call, aa: plain };
  const ids = ["plain", "call", "aa"] as const;
  await warm(call);
  const calls = Math.max(1, Math.ceil(BATCH_MS / (await warm(plain))));
  const records: { readonly call: PairedTime[]; readonly aa: PairedTime[] } = { call: [], aa: [] };
  for (let round = 0; round < rounds; round += 1) {
    const order = armOrder(ids, round);
    const ms = { plain: 0, call: 0, aa: 0 };
    for (const id of order) ms[id] = await timeOf(arms[id], calls);
    for (const id of ["call", "aa"] as const) {
      records[id].push({ case: name, round, first: order.indexOf("plain") < order.indexOf(id) ? "a" : "b", a: ms.plain, b: ms[id] });
    }
  }
  return records;
}

/**
 * This function reads the gate. A case with a call above the limit is a block. A read with too much noise gets one second
 * read with two times the rounds.
 */
export async function routeGate(cases: readonly RouteCase[], rounds: number = ROUNDS): Promise<RouteRead> {
  const { read } = await readTwice<RouteRead>(
    async (count) => {
      const call: PairedTime[] = [];
      const aa: PairedTime[] = [];
      for (const one of cases) {
        const records = await roundsOf(one, count);
        call.push(...records.call);
        aa.push(...records.aa);
      }
      const verdict = limitVerdict(call, aa, { limit: LIMIT, aaFrom: "rounds" });
      return { verdict, gate: gateOf(verdict.cases) };
    },
    { rounds, outcomeOf: ({ gate }) => gate.outcome },
  );
  return read;
}
