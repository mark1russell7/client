/**
 * The speed gate of `highways.route`: the time of a call against the time of the plain function of the library, on the
 * same graph. The verdict, the A/A noise and the second read come from `@mark1russell7/rigor-bench`.
 *
 * - The arms share one process, and their order turns each round. A ratio in one process has little noise.
 *   The command `route-gate.ts` fails for a block and for a read with too much noise.
 *   A test of the package fails for a block only, because a second program on the same runner adds noise.
 * - The arm `aa` is the plain function again. Its difference from `plain` is the noise of the computer.
 * - The harness has timed rounds for plain functions only, and a call gives a promise. Thus this file has the loop of the rounds.
 */

import { armOrder, gateLine, gateOf, limitVerdict, readTwice, type Gate, type LimitVerdict, type PairedTime } from "@mark1russell7/rigor-bench";

/** The name of the gate in its record and in its line. */
export const TITLE = "The speed gate of highways.route";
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

/** A clock that gives the time in milliseconds. */
export type Clock = () => number;

/** The options of one read. */
export interface RouteGateOptions {
  /** The rounds of the first read. The default is `ROUNDS`. */
  readonly rounds?: number;
  /** The clock of the read. The default is the clock of the process. A test gives a made-up clock. */
  readonly now?: Clock;
}

/** This function gives the time of `calls` routes one after the other, in milliseconds. */
async function timeOf(route: Route, calls: number, now: Clock): Promise<number> {
  const start = now();
  for (let i = 0; i < calls; i += 1) await route();
  return now() - start;
}

/** This function warms an arm, and gives the time of one route at the end of the warm-up. */
async function warm(route: Route, now: Clock): Promise<number> {
  const end = now() + WARM_MS;
  let last = await timeOf(route, 1, now);
  while (now() < end) last = await timeOf(route, 1, now);
  return last;
}

/** This function times the rounds of one case: the call against the plain function, and the plain function against itself. */
async function roundsOf({ name, plain, call }: RouteCase, rounds: number, now: Clock): Promise<{ readonly call: PairedTime[]; readonly aa: PairedTime[] }> {
  const arms = { plain, call, aa: plain };
  const ids = ["plain", "call", "aa"] as const;
  await warm(call, now);
  const calls = Math.max(1, Math.ceil(BATCH_MS / (await warm(plain, now))));
  const records: { readonly call: PairedTime[]; readonly aa: PairedTime[] } = { call: [], aa: [] };
  for (let round = 0; round < rounds; round += 1) {
    const order = armOrder(ids, round);
    const ms = { plain: 0, call: 0, aa: 0 };
    for (const id of order) ms[id] = await timeOf(arms[id], calls, now);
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
export async function routeGate(cases: readonly RouteCase[], { rounds = ROUNDS, now = () => performance.now() }: RouteGateOptions = {}): Promise<RouteRead> {
  const { read } = await readTwice<RouteRead>(
    async (count) => {
      const call: PairedTime[] = [];
      const aa: PairedTime[] = [];
      for (const one of cases) {
        const records = await roundsOf(one, count, now);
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

/** This function gives the line of a read with the outcome of each case, or undefined for a pass. A read with `enforced` fails its check. */
export function routeLine({ gate, verdict }: RouteRead, enforced: boolean): ReturnType<typeof gateLine> {
  return gateLine(
    verdict.cases.map(({ case: name, outcome }) => ({ case: name, outcome: outcome === "cannot decide" ? "no read" : outcome })),
    { title: TITLE, enforced, reason: gate.reason },
  );
}
