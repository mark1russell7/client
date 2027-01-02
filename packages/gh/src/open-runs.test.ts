import { describe, expect, it } from "vitest";
import { ACTIVE_RUN_STATUSES } from "./dispatch-group.js";
import { OPEN_RUN_STATES, readOpenRuns, readRuns, WAITING_RUN_STATES } from "./open-runs.js";
import { RELEASE_WAITING } from "./release-runs.js";

interface Run {
  readonly id: number;
  readonly status: string;
}

/** A reader of pages over a list of runs: it gives 100 runs on each page, and keeps each read. */
function pagesOf(runs: readonly Run[]) {
  const reads: (readonly [string, number])[] = [];
  const read = async (state: string, page: number): Promise<readonly Run[]> => {
    reads.push([state, page]);
    return runs.filter((run) => run.status === state).slice((page - 1) * 100, page * 100);
  };
  return { reads, read };
}

const runs = (length: number, status: string, from = 1): Run[] => Array.from({ length }, (_, i) => ({ id: from + i, status }));

describe("the states of an open run", () => {
  it("has one list for each reader of the package", () => {
    expect([...ACTIVE_RUN_STATUSES].sort()).toEqual([...OPEN_RUN_STATES].sort());
    expect([...RELEASE_WAITING].sort()).toEqual([...WAITING_RUN_STATES].sort());
    expect(OPEN_RUN_STATES.filter((state) => !(WAITING_RUN_STATES as readonly string[]).includes(state))).toEqual(["in_progress"]);
  });
});

describe("readRuns", () => {
  it("gives the runs of each page, and tells when the list is longer than its pages", async () => {
    const some = pagesOf(runs(230, "queued"));
    const whole = await readRuns("runs", 5, (page) => some.read("queued", page));
    expect([whole.runs.length, whole.whole, some.reads.length]).toEqual([230, true, 3]);
    const cut = await readRuns("runs", 2, (page) => some.read("queued", page));
    expect([cut.runs.length, cut.whole]).toEqual([200, false]);
  });
});

describe("readOpenRuns", () => {
  it("reads each open state, and names the state whose list it cut", async () => {
    const fake = pagesOf([...runs(3, "in_progress"), ...runs(150, "queued", 1000), ...runs(4, "completed", 5000)]);
    const read = await readOpenRuns("runs", 1, fake.read);
    expect([read.runs.length, read.cut]).toEqual([103, ["queued"]]);
    expect(fake.reads).toEqual(OPEN_RUN_STATES.map((state) => [state, 1]));
    expect((await readOpenRuns("runs", 2, fake.read)).cut).toEqual([]);
  });

  it("counts a run one time when its state changes between two reads, with its last state", async () => {
    const read = await readOpenRuns("runs", 1, async (state) => (state === "queued" || state === "in_progress" ? [{ id: 7, status: state }] : []));
    expect(read.runs).toEqual([{ id: 7, status: OPEN_RUN_STATES.filter((state) => state === "queued" || state === "in_progress").at(-1) }]);
  });
});
