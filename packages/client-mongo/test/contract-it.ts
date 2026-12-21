/**
 * The time limit of the cases of the storage contract on a real MongoDB.
 *
 * A case of the contract is a short run of calls: a write is a transaction on a replica set. The cases ran with the default
 * limit of vitest, 5000 ms. The job of the storage tests starts 14 files together on one `mongod` of two cores. A write
 * race that reads 15 000 times and an event of 18 MB use that server at the same time. In one run, the case `clear()
 * deletes every item` did not end in 5000 ms in the first suite. The same case took 3439 ms in the second suite and 25 ms
 * in the third suite, later in the run. In the first suite, another case took 4.7 s, and the cases of the third suite took
 * 16 ms to 370 ms. The calls are the same in each suite, so the time is a queue on the server and no step of the case.
 */

/** The limit of one case, in milliseconds. It is five times the longest wait of the loaded run (5.8 s). */
export const CONTRACT_CASE_TIMEOUT_MS = 30_000;

/**
 * This function gives the limit of one case. The variable `CONTRACT_CASE_TIMEOUT_MS` sets another limit: the repeat gate of
 * CI sets 1 ms to show that the gate fails when the limit is too short. A value that is no whole number above 0 gives the default.
 */
export function timeoutOf(env: Readonly<Record<string, string | undefined>>): number {
  const value = Number(env["CONTRACT_CASE_TIMEOUT_MS"]);
  return Number.isInteger(value) && value > 0 ? value : CONTRACT_CASE_TIMEOUT_MS;
}

/** The part of the test API that a case of the contract needs. */
export interface ContractItApi<Context> {
  (name: string, options: { timeout: number }, body: (context: Context) => Promise<void>): unknown;
}

/**
 * This function gives the `it` of the contract suite: it declares each case with the time limit of this file.
 * The limit is an argument, so a test can use another one. The default is `timeoutOf(process.env)`.
 */
export function contractIt<Context>(it: ContractItApi<Context>, timeout: number = timeoutOf(process.env)): (name: string, body: (context: Context) => Promise<void>) => unknown {
  return (name, body) => it(name, { timeout }, body);
}
