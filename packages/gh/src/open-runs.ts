/**
 * The open runs of GitHub Actions: the states of a run that did not end, and the one reader of the pages of a list of runs.
 *
 * GitHub gives at most 100 runs on a page, and a list can be longer than the pages that a caller reads. Thus each read tells if it has the
 * whole list. The caller gives the read of one page, so this module starts no process.
 */

import { readPages } from "./pages.js";

/** The states of a run that waits: for a runner, for its group, for an approval or for its start. */
export const WAITING_RUN_STATES = ["queued", "pending", "waiting", "requested"] as const;

/** The states of a run that did not end. GitHub filters a list of runs by one of them for each request. */
export const OPEN_RUN_STATES = ["queued", "pending", "waiting", "requested", "in_progress"] as const;

/** One state of an open run. */
export type OpenRunState = (typeof OPEN_RUN_STATES)[number];

/** The runs of one page of the REST API: the largest page of GitHub. */
export const RUNS_PAGE = 100;

/** The runs of a list, and `true` when the list has no more runs. */
export interface RunsRead<T> {
  readonly runs: readonly T[];
  readonly whole: boolean;
}

/** One page of a list of runs: its runs, or its runs with the count of the whole list (`total_count` of the API). */
export type RunsPage<T> = readonly T[] | { readonly runs: readonly T[]; readonly total?: number | undefined };

/**
 * This function reads the runs of a list, at most `mostPages` pages. It also gives the runs of a list that it cuts, with `whole` false.
 * A run can move from one page to the next one between two reads, so each id counts one time. With the count of the list in the page, a list
 * that fills its last page is whole.
 *
 * @param list - The name of the list for the telemetry, with no owner and no number
 * @param mostPages - The most pages of the list
 * @param read - The read of one page of `RUNS_PAGE` runs, from page 1
 */
export async function readRuns<T extends { readonly id: number }>(list: string, mostPages: number, read: (page: number) => Promise<RunsPage<T>>): Promise<RunsRead<T>> {
  const found = new Map<number, T>();
  const all = await readPages(list, 1, mostPages, async (page: number) => {
    const answer = await read(page);
    const { runs: items, total = Number.POSITIVE_INFINITY } = "runs" in answer ? answer : { runs: answer };
    for (const run of items) found.set(run.id, run);
    return { items, next: items.length < RUNS_PAGE || page * RUNS_PAGE >= total ? undefined : page + 1 };
  });
  return { runs: [...found.values()], whole: all !== undefined };
}

/**
 * This function reads the open runs of a repository or of a workflow: the list of each open state. A run can change its state between two
 * reads, so each id counts one time, with its last state. `cut` names each state whose list has more runs than `mostPages` pages.
 *
 * @param list - The name of the list for the telemetry, with no owner and no number
 * @param mostPages - The most pages of each state
 * @param read - The read of one page of a state
 */
export async function readOpenRuns<T extends { readonly id: number }>(
  list: string,
  mostPages: number,
  read: (state: OpenRunState, page: number) => Promise<RunsPage<T>>,
): Promise<{ readonly runs: readonly T[]; readonly cut: readonly OpenRunState[] }> {
  const found = new Map<number, T>();
  const cut: OpenRunState[] = [];
  for (const state of OPEN_RUN_STATES) {
    const { runs, whole } = await readRuns(list, mostPages, (page) => read(state, page));
    for (const run of runs) found.set(run.id, run);
    if (!whole) cut.push(state);
  }
  return { runs: [...found.values()], cut };
}
