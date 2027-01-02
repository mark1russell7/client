import * as cronHome from "@mark1russell7/algebra/cron";
import { parseYaml } from "@procedures/json";
import { describe, expect, it, vi } from "vitest";
import {
  cronLineOf, cronLines, cronSchedules, cronPeriodMs, cronTimes, dropRecord, fillOf, gitHubCron, hasDispatchTrigger, nextCronTime, nightlyTickTimes, periodGrace, PUSH_FRESH_MS, readCronLine, reconcileDue, redStreak, schedulePeriods, scheduleProblem, workflowName,
} from "./scheduled-runs.js";

// The times of the home package, so a test can count them.
vi.mock("@mark1russell7/algebra/cron", { spy: true });

const H = 3600_000;
const D = 24 * H;
const run = (id: number, created: string, conclusion: string | null, status = "completed") =>
  ({ id, status, conclusion, created_at: created, html_url: `https://github.com/o/r/actions/runs/${id}` });
const base = { repo: "client", name: "Nightly", crons: ["17 3 * * *"], workflowUrl: "https://github.com/o/client/actions/workflows/nightly.yml" };

describe("cron", () => {
  it("reads steps, ranges, lists and names, and refuses a line it cannot read", () => {
    expect(gitHubCron("*/15 1-3 * * MON-FRI")).toMatchObject({ minutes: [0, 15, 30, 45], hours: [1, 2, 3], weekdays: [1, 2, 3, 4, 5] });
    expect(gitHubCron("0 0 * * 7")?.weekdays).toEqual([0]);
    expect(gitHubCron("0 0 * *")).toBeNull();
    expect(gitHubCron("61 0 * * *")).toBeNull();
  });

  // GitHub documents 20/15 as each 15 minutes from minute 20. The parser of algebra refuses it, and GitHub refuses a macro.
  it("reads a step after one number as GitHub does, and refuses a macro", () => {
    expect(gitHubCron("20/15 * * * *")?.minutes).toEqual([20, 35, 50]);
    expect(gitHubCron("5,20/15 6/6 * * *")).toMatchObject({ minutes: [5, 20, 35, 50], hours: [6, 12, 18] });
    expect(gitHubCron("@daily")).toBeNull();
  });

  it("gives each time of a cron of each minute, also above the usual limit of the times", () => {
    expect(cronTimes(["* * * * *"], 0, 2 * D)).toHaveLength(2880);
    expect(cronPeriodMs(["* * * * *"])).toBe(60_000);
  });

  it("gives the distance of the next two times for a schedule with one time in two years, and null for a date that does not come", () => {
    // 29 February of 2028 and of 2032.
    expect(cronPeriodMs(["0 0 29 2 *"], Date.UTC(2027, 0, 1))).toBe(1461 * D);
    expect(cronPeriodMs(["0 0 29 2 *"], Date.UTC(2028, 2, 1))).toBe(1461 * D);
    expect(cronPeriodMs(["0 0 31 2 *"])).toBeNull();
    expect(nextCronTime(["0 0 31 2 *"], 0)).toBeNull();
  });

  it("gives the largest gap of the year as the period", () => {
    expect(cronPeriodMs(["17 3 * * *"])).toBe(D);
    expect(cronPeriodMs(["0 */6 * * *"])).toBe(6 * H);
    // The work days only: Friday to Monday is the largest gap.
    expect(cronPeriodMs(["0 5 * * 1-5"])).toBe(3 * D);
    expect(cronPeriodMs(["0 5 * * 1"])).toBe(7 * D);
    // Two lines make one schedule.
    expect(cronPeriodMs(["0 0 * * *", "0 12 * * *"])).toBe(12 * H);
    expect(cronPeriodMs(["bad"])).toBeNull();
  });

  it("does not add Sunday to a step of the weekday", () => {
    expect(gitHubCron("0 0 * * 1/2")?.weekdays).toEqual([1, 3, 5]);
    expect(gitHubCron("0 0 * * 0/3")?.weekdays).toEqual([0, 3, 6]);
  });

  it("finds the period of a cron of each minute from some days of its times", () => {
    const fires = vi.mocked(cronHome.fireTimes);
    fires.mockClear();
    expect(cronPeriodMs(["* * * * *"])).toBe(60_000);
    const count = fires.mock.results.reduce((sum, { value }) => sum + (value as readonly number[]).length, 0);
    expect(count).toBeLessThan(10 * 1440);
    // A schedule of the work days repeats after one week.
    fires.mockClear();
    expect(cronPeriodMs(["* * * * 1-5"])).toBe(2 * 24 * 3600_000 + 60_000);
    expect(fires.mock.results.reduce((sum, { value }) => sum + (value as readonly number[]).length, 0)).toBeLessThan(20 * 1440);
  });

  it("gives the times of a line in its time zone, also over a change of the clock", () => {
    const line = cronLineOf({ cron: "0 3 * * *", timezone: "America/New_York" });
    expect(line).toBe("CRON_TZ=America/New_York 0 3 * * *");
    // New York changes its clock on 2026-11-01.
    const times = cronTimes([line], Date.UTC(2026, 9, 31), Date.UTC(2026, 10, 3));
    expect(times.map((time) => new Date(time).toISOString())).toEqual(["2026-10-31T07:00:00.000Z", "2026-11-01T08:00:00.000Z", "2026-11-02T08:00:00.000Z"]);
    expect(nextCronTime([line], Date.UTC(2026, 9, 31, 12))).toBe(Date.UTC(2026, 10, 1, 8));
    expect(readCronLine(line)).toMatchObject({ zone: "America/New_York" });
    expect(cronLineOf({ cron: "0 3 * * *" })).toBe("0 3 * * *");
    for (const bad of ["CRON_TZ=Nowhere/Town 0 3 * * *", "CRON_TZ=UTC", "CRON_TZ=UTC 0 3 * *"]) expect(readCronLine(bad), bad).toBeNull();
  });

  it("finds the cron lines and the name of a workflow file", () => {
    const yaml = "name: Nightly bench\non:\n  schedule:\n    - cron: '17 3 * * *'  # nightly\n    - cron: \"0 12 * * 1\"\n  workflow_dispatch:\n";
    expect(cronLines(yaml)).toEqual(["17 3 * * *", "0 12 * * 1"]);
    expect(workflowName(yaml, ".github/workflows/nightly.yml")).toBe("Nightly bench");
    expect(cronLines("on: push\n")).toEqual([]);
    expect(workflowName("on: push\n", ".github/workflows/ci.yml")).toBe("ci.yml");
  });

  // An hourly cron with the action nightly-tick has one night run a day, so a dropped hourly tick is no missed night run.
  const tickYaml = (uses: string, after = '"03:30"') =>
    `on:\n  schedule:\n    - cron: "35 * * * *"\n  workflow_dispatch:\njobs:\n  tick:\n    runs-on: ubuntu-latest\n    steps:\n` +
    `      - uses: actions/checkout@v6\n      - id: tick\n        uses: ${uses}\n        with:\n          job: night\n          after: ${after}\n` +
    `      - run: echo next\n        with:\n          after: "09:00"\n`;

  it("gives one daily line for a workflow that uses nightly-tick, at the time of its input after", () => {
    expect(nightlyTickTimes(tickYaml("./.github/actions/nightly-tick"))).toEqual(["03:30"]);
    expect(cronLines(tickYaml("mark1russell7/template/.github/actions/nightly-tick@v1"))).toEqual(["30 3 * * *"]);
    expect(cronLines(tickYaml("'mark1russell7/template/.github/actions/nightly-tick@0123abc'", "'00:05'"))).toEqual(["5 0 * * *"]);
    expect(cronPeriodMs(cronLines(tickYaml("./.github/actions/nightly-tick")))).toBe(D);
  });

  it("keeps the hourly cron of a workflow with no nightly-tick, or with an after of the next step only", () => {
    expect(cronLines(tickYaml("./.github/actions/other-tick"))).toEqual(["35 * * * *"]);
    expect(cronLines(tickYaml("./.github/actions/nightly-tick", '"25:00"'))).toEqual(["35 * * * *"]);
  });
});

describe("the lines of a workflow file", () => {
  const cron = (line: string): string[] => cronLines(`on:\n  schedule:\n    ${line}\n`);

  it("reads a cron line with each quote, with a comment and with no quote", () => {
    for (const line of ["- cron: '5 4 * * *'", '- cron: "5 4 * * *"', "- cron: 5 4 * * *", "- cron: 5 4 * * * # night", "-   cron :  '5 4 * * *' # night", "cron: '5 4 * * *'"])
      expect(cron(line), line).toEqual(["5 4 * * *"]);
  });

  it("gives no cron line for a comment, an empty value and a quote with no end", () => {
    for (const line of ["# - cron: '5 4 * * *'", "- cron:", "- cron: ''", "- cron: '5 4 * * *", "- cron: '5 4 * * *\"", "- crons: '5 4 * * *'"]) expect(cron(line), line).toEqual([]);
    expect(cronLines("# schedule:\n- schedule: x\n  - cron: '5 4 * * *'\n")).toEqual([]);
  });

  it("reads the name at the start of a line, with and without quotes", () => {
    const name = (text: string): string => workflowName(text, ".github/workflows/ci.yml");
    expect(["name: A b", "name : 'A b'", 'x: 1\r\nname: "A b"\r\n', "names: c\nname: A b"].map(name)).toEqual(["A b", "A b", "A b", "A b"]);
    expect(name("name: 'A b")).toBe("'A b");
    expect(["name:\n", "jobs:\n  name: c\n", "- name: c\n"].map(name)).toEqual(["ci.yml", "ci.yml", "ci.yml"]);
  });

  it("starts a comment only after a white space", () => {
    expect(hasDispatchTrigger("on: [push#1, workflow_dispatch]\n")).toBe(true);
    expect(hasDispatchTrigger("on: [push#1] # workflow_dispatch\n")).toBe(false);
    expect(hasDispatchTrigger("on: [push]\t# workflow_dispatch\n")).toBe(false);
  });

  it("finds the action nightly-tick only at the end of the path of an action", () => {
    const step = (uses: string, after = "after: '03:30'"): string[] => nightlyTickTimes(`steps:\n  - uses: ${uses}\n    with:\n      ${after}\n`);
    expect(["o/r/nightly-tick@v1 # v1", '"o/r/nightly-tick"', "./nightly-tick"].map((uses) => step(uses))).toEqual([["03:30"], ["03:30"], ["03:30"]]);
    expect(["o/nightly-ticks", "nightly-tick", "o/nightly-tick/x", "o/a b/nightly-tick"].map((uses) => step(uses))).toEqual([[], [], [], []]);
    expect(["after: 24:00", "after: 3:30", "- after: '03:30'", "after: 03:30 x"].map((after) => step("./nightly-tick", after))).toEqual([[], [], [], []]);
  });
});

describe("a workflow file read as a document", () => {
  const options = { parse: (text: string): unknown => parseYaml(text) };
  const both = (yaml: string) => [cronLines(yaml), cronLines(yaml, options)];

  it("finds the schedules in each form of YAML, and only in the triggers", () => {
    expect(cronLines('on: { schedule: [{ cron: "0 3 * * *" }] }\n', options)).toEqual(["0 3 * * *"]);
    expect(cronLines('on:\n  schedule:\n    - cron: >-\n        0 3\n        * * *\n', options)).toEqual(["0 3 * * *"]);
    // A cron of an action in a job is no schedule of the workflow.
    const job = 'on:\n  schedule:\n    - cron: "0 3 * * *"\njobs:\n  a:\n    steps:\n      - uses: x/y@v1\n        with:\n          cron: "5 5 * * *"\n';
    expect(cronLines(job, options)).toEqual(["0 3 * * *"]);
    for (const text of ["on: push\n", "a: [\n", "- a\n", ""]) expect(cronLines(text, options), text).toEqual([]);
  });

  it("reads the time zone of each schedule, before or after its cron line", () => {
    const yaml = 'on:\n  schedule:\n    - cron: "0 3 * * *"\n      timezone: "Europe/Paris" # the office\n    - timezone: Asia/Tokyo\n      cron: "0 4 * * *"\n    - cron: "0 5 * * *"\njobs:\n  a:\n    with:\n      timezone: UTC\n';
    const lines = ["CRON_TZ=Europe/Paris 0 3 * * *", "CRON_TZ=Asia/Tokyo 0 4 * * *", "0 5 * * *"];
    expect(both(yaml)).toEqual([lines, lines]);
    expect(cronSchedules(yaml)[0]).toEqual({ cron: "0 3 * * *", timezone: "Europe/Paris" });
  });

  it("finds the trigger workflow_dispatch in each form", () => {
    for (const yaml of ["on: {schedule: [{cron: '0 0 * * *'}], workflow_dispatch: }\n", "on:\n- schedule\n- workflow_dispatch\n", "on:\n  'workflow_dispatch':\n", "on:\n  [push,\n  workflow_dispatch]\n"]) expect(hasDispatchTrigger(yaml, options), yaml).toBe(true);
    for (const yaml of ["on: push\njobs:\n  workflow_dispatch: {}\n", "on: [push] # workflow_dispatch\n"]) expect(hasDispatchTrigger(yaml, options), yaml).toBe(false);
    // The reader of lines knows a list at the column of its key.
    expect(hasDispatchTrigger("on:\n- schedule\n- workflow_dispatch\n")).toBe(true);
  });

  it("reads the name with no comment and with its quotes", () => {
    const names: Array<[string, string]> = [["name: 'it''s one'\n", "it's one"], ["name: 'Nightly' # each night\n", "Nightly"], ["name: Nightly # each night\n", "Nightly"], ["name:\n", "ci.yml"]];
    for (const [yaml, name] of names) expect([workflowName(yaml, "ci.yml"), workflowName(yaml, "ci.yml", options)], yaml).toEqual([name, name]);
    expect(workflowName('name: "a \\u00e9"\n', "ci.yml", options)).toBe("a é");
  });

  it("finds the night times of the action, and takes the reader of the caller in its place", () => {
    const yaml = 'on:\n  schedule:\n    - cron: "35 * * * *"\njobs:\n  tick:\n    steps:\n      - { uses: ./.github/actions/nightly-tick, with: { after: "03:30" } }\n';
    expect(nightlyTickTimes(yaml, options)).toEqual(["03:30"]);
    expect(cronLines(yaml, options)).toEqual(["30 3 * * *"]);
    expect(cronLines(yaml, { ...options, nightTimes: () => [] })).toEqual(["35 * * * *"]);
    expect(cronLines(yaml, { nightTimes: () => ["22:05"] })).toEqual(["5 22 * * *"]);
  });
});

describe("red streak", () => {
  const now = Date.parse("2026-12-01T22:00:00Z");
  const weekly = { ...base, name: "Coverage", crons: ["0 5 * * 1"] };

  it("gives a notice of its own kind for two red runs in a row, with the link of each run", () => {
    const p = scheduleProblem({ ...weekly, now, runs: [run(46, "2026-11-30T05:10:00Z", "failure"), run(45, "2026-11-23T05:10:00Z", "failure")] });
    expect(p).toMatchObject({ kind: "red-streak", key: "red-streak:client:46", url: "https://github.com/o/r/actions/runs/46" });
    expect(p?.text).toContain("2 scheduled runs in a row are red");
    expect(p?.text).toContain("https://github.com/o/r/actions/runs/46");
    expect(p?.text).toContain("https://github.com/o/r/actions/runs/45");
  });

  it("gives the plain red line for one red run, and none when a green run, a cancelled run or no run is the newest", () => {
    expect(scheduleProblem({ ...weekly, now, runs: [run(46, "2026-11-30T05:10:00Z", "failure"), run(45, "2026-11-23T05:10:00Z", "success")] })?.kind).toBe("red");
    expect(scheduleProblem({ ...weekly, now, runs: [run(46, "2026-11-30T05:10:00Z", "success"), run(45, "2026-11-23T05:10:00Z", "failure"), run(44, "2026-11-16T05:10:00Z", "failure")] })).toBeNull();
    expect(scheduleProblem({ ...weekly, now, runs: [run(46, "2026-11-30T05:10:00Z", "failure"), run(45, "2026-11-23T05:10:00Z", "cancelled"), run(44, "2026-11-16T05:10:00Z", "failure")] })?.kind).toBe("red");
  });

  it("passes over a run that still runs, counts each red kind, and gives a new key for a third red run", () => {
    const runs = [run(48, "2026-12-07T05:10:00Z", null, "in_progress"), run(47, "2026-12-07T05:00:00Z", "timed_out"), run(46, "2026-11-30T05:10:00Z", "startup_failure"), run(45, "2026-11-23T05:10:00Z", "failure")];
    expect(redStreak(runs).map((r) => r.id)).toEqual([47, 46, 45]);
    const p = scheduleProblem({ ...weekly, now: Date.parse("2026-12-07T22:00:00Z"), runs });
    expect(p).toMatchObject({ kind: "red-streak", key: "red-streak:client:47" });
    expect(p?.text).toContain("3 scheduled runs in a row are red");
  });

  it("is the empty streak for a green newest run, and for no run", () => {
    expect(redStreak([])).toEqual([]);
    expect(redStreak([run(2, "2026-11-30T05:10:00Z", "success"), run(1, "2026-11-23T05:10:00Z", "failure")])).toEqual([]);
  });
});

describe("scheduleProblem", () => {
  const now = Date.parse("2026-11-01T22:00:00Z");

  it("names a red newest completed run, with its link, and passes over a run that still runs", () => {
    const p = scheduleProblem({ ...base, now, runs: [run(9, "2026-11-01T21:00:00Z", null, "in_progress"), run(8, "2026-11-01T03:17:00Z", "failure")] });
    expect(p).toMatchObject({ kind: "red", key: "red:client:8", url: "https://github.com/o/r/actions/runs/8" });
    expect(p?.text).toBe("client Nightly: the scheduled run of 2026-11-01 03:17 UTC is red (failure).");
    expect(scheduleProblem({ ...base, now, runs: [run(8, "2026-11-01T03:17:00Z", "success")] })).toBeNull();
    expect(scheduleProblem({ ...base, now, runs: [run(8, "2026-11-01T03:17:00Z", "cancelled")] })).toBeNull();
  });

  it("names a schedule with no run for 3 periods, and gives a new workflow 3 periods first", () => {
    const old = scheduleProblem({ ...base, now, runs: [run(1, "2026-10-28T22:00:00Z", "success")] });
    expect(old).toMatchObject({ kind: "missing", key: "missing:client:Nightly", url: base.workflowUrl, newest: Date.parse("2026-10-28T22:00:00Z") });
    expect(old?.text).toMatch(/^client Nightly: its last scheduled run was 4 days ago, with no green run of any event since, and its schedule runs at least every 24 h\./);
    // 3 periods and less than the grace: no problem. GitHub drops scheduled runs under load.
    expect(scheduleProblem({ ...base, now, runs: [run(1, "2026-10-29T21:30:00Z", "success")] })).toBeNull();
    // 2 dropped periods: no problem.
    expect(scheduleProblem({ ...base, now, runs: [run(1, "2026-10-30T03:17:00Z", "success")] })).toBeNull();
    expect(scheduleProblem({ ...base, now, runs: [], scheduledSince: now - D })).toBeNull();
    // A cron line added to an older workflow, after its last run: the count starts at the cron line.
    const longAgo = new Date(now - 30 * D).toISOString();
    const oldRun = { id: 1, path: "p", status: "completed", conclusion: "success", created_at: longAgo, html_url: "u" };
    expect(scheduleProblem({ ...base, now, runs: [oldRun], scheduledSince: now - D })).toBeNull();
    expect(scheduleProblem({ ...base, now, runs: [oldRun], scheduledSince: now - 5 * D })?.text).toMatch(/since its schedule was added/);
    expect(scheduleProblem({ ...base, now, runs: [], scheduledSince: now - 5 * D })?.text).toMatch(/no scheduled run in the 5 days since its schedule was added/);
    expect(scheduleProblem({ ...base, now, runs: [] })).toBeNull();
  });

  it("counts a green run of any event after the last scheduled run as fresh, and names it when it is old too", () => {
    const dropped = [run(1, "2026-10-27T03:17:00Z", "success")];
    expect(scheduleProblem({ ...base, now, runs: dropped })?.kind).toBe("missing");
    // A push deploy at 07:31Z keeps the site fresh.
    expect(scheduleProblem({ ...base, now, runs: dropped, green: { created_at: "2026-11-01T07:31:00Z", event: "push" } })).toBeNull();
    // A green run that is old too names itself.
    const stale = scheduleProblem({ ...base, now, runs: dropped, green: { created_at: "2026-10-28T09:00:00Z", event: "push" } });
    expect(stale?.text).toMatch(/^client Nightly: its last green run \(push\) was 5 days ago, with no green run of any event since/);
    // A green run older than the last scheduled run changes nothing.
    expect(scheduleProblem({ ...base, now, runs: dropped, green: { created_at: "2026-10-20T00:00:00Z", event: "push" } })?.text).toMatch(/its last scheduled run was/);
  });

  it("takes the limits of the caller", () => {
    const now = Date.parse("2026-11-20T06:00:00Z");
    const problem = (limits: object) => scheduleProblem({ ...base, runs: [run(1, "2026-11-18T03:20:00Z", "success")], scheduledSince: 0, now, limits });
    expect(problem({})).toBeNull();
    expect(problem({ missingPeriods: 1 })).toMatchObject({ kind: "missing" });
    expect(problem({ missingPeriods: 1, graceMs: 2 * D })).toBeNull();
  });

  it("gives two workflows with one name two keys", () => {
    const now = Date.parse("2026-11-20T06:00:00Z");
    const keyOf = (file?: string) => scheduleProblem({ ...base, runs: [], scheduledSince: 0, now, file })?.key;
    expect([keyOf("a.yml"), keyOf("b.yml"), keyOf()]).toEqual(["missing:client:a.yml", "missing:client:b.yml", "missing:client:Nightly"]);
  });

  it("names a cron line that never runs, after each other problem", () => {
    const now = Date.parse("2026-11-20T06:00:00Z");
    const problem = (crons: readonly string[], over: object = {}) => scheduleProblem({ ...base, crons, runs: [], scheduledSince: now - H, now, file: "n.yml", ...over });
    expect(problem(["0 0 31 2 *"])).toMatchObject({ kind: "never", key: "never:client:n.yml", text: expect.stringContaining('"0 0 31 2 *"') as string });
    expect(problem(["17 3 * * *", "bad"])).toMatchObject({ kind: "never", text: expect.stringContaining('from "bad".') as string });
    expect(problem(["17 3 * * *", "bad"], { runs: [run(9, "2026-11-20T03:20:00Z", "failure")] })).toMatchObject({ kind: "red" });
    expect(problem(["17 3 * * *"])).toBeNull();
  });

  it("names a workflow that GitHub turned off at once, and an active workflow is no problem by its state", () => {
    const recent = [run(1, "2026-11-01T03:17:00Z", "success")];
    expect(scheduleProblem({ ...base, now, runs: recent, file: "nightly.yml", state: "disabled_inactivity" })).toEqual({
      kind: "schedule-off",
      key: "schedule-off:client:nightly.yml",
      url: base.workflowUrl,
      text: "client Nightly: GitHub turned the workflow off (disabled_inactivity), so its schedule makes no run.",
    });
    expect(scheduleProblem({ ...base, now, runs: recent, state: "active" })).toBeNull();
  });
});


describe("the reconcile of dropped periods", () => {
  const t = (s: string) => Date.parse(`2026-11-18T${s}:00Z`);
  const PAGES = ["57 */3 * * *"];

  it("gives the times of a window with no repeats, and the next time", () => {
    expect(cronTimes(PAGES, t("00:00"), t("23:59")).map((x) => new Date(x).toISOString().slice(11, 16)))
      .toEqual(["00:57", "03:57", "06:57", "09:57", "12:57", "15:57", "18:57", "21:57"]);
    expect(cronTimes(["0 */6 * * *", "0 0,12 * * *"], t("00:00"), t("23:59"))).toHaveLength(4);
    expect(cronTimes(PAGES, t("10:00"), t("10:00"))).toEqual([]);
    expect(cronTimes(["bad"], t("00:00"), t("23:59"))).toEqual([]);
    expect(nextCronTime(PAGES, t("21:57"))).toBe(Date.parse("2026-11-19T00:57:00Z"));
    expect(nextCronTime(PAGES, t("21:56"))).toBe(t("21:57"));
    expect(nextCronTime(["bad"], t("00:00"))).toBeNull();
  });

  it("keeps a grace of 60 minutes, or of half a shorter period", () => {
    expect(periodGrace(0, 3 * H)).toBe(H);
    expect(periodGrace(0, 10 * 60_000)).toBe(5 * 60_000);
  });

  // GitHub made the run of 06:57 at 07:59, and then no run for 3 cron times.
  it("finds the 3 dropped Pages periods after the run of 07:59, and starts only the period of now", () => {
    const scheduled = [t("07:59"), t("04:10"), t("01:05")];
    const periods = schedulePeriods({ crons: PAGES, scheduled, started: [], from: t("00:00"), now: t("18:30") });
    expect(periods.map((p) => p.scheduled)).toEqual([true, true, true, false, false, false]);
    const rec = dropRecord(periods);
    expect(rec).toMatchObject({ slots: 6, scheduled: 3, dropped: 3, unserved: 3, started: 0, both: 0, rate: 0.5, newestDrop: "2026-11-18T15:57:00.000Z" });
    expect(reconcileDue(periods, t("18:30"))).toBe(t("15:57"));
    // One start for each period: a started period and a period with a failed start get no second start.
    const after = schedulePeriods({ crons: PAGES, scheduled, started: [t("15:57")], from: t("00:00"), now: t("18:30") });
    expect(reconcileDue(after, t("18:30"))).toBeNull();
    expect(dropRecord(after)).toMatchObject({ dropped: 3, unserved: 2, started: 1 });
    expect(reconcileDue(periods, t("18:30"), new Set([t("15:57")]))).toBeNull();
  });

  // GitHub made no run for 4 of 8 cron times.
  it("counts 4 of 8 dropped periods of a 3-hour cron, and starts no period that ended", () => {
    const scheduled = [t("18:15"), t("12:20"), t("06:05"), t("00:10")];
    const now = Date.parse("2026-11-19T00:30:00Z");
    const periods = schedulePeriods({ crons: ["0 */3 * * *"], scheduled, started: [], from: t("00:00"), now });
    expect(dropRecord(periods)).toMatchObject({ slots: 8, dropped: 4, rate: 0.5, newestDrop: "2026-11-18T21:00:00.000Z" });
    // The period of 00:00 of 11-19 is in its grace, so it is not in the list, and the period of 21:00 ended.
    expect(reconcileDue(periods, now)).toBeNull();
  });

  it("lists no period in its grace, and none from an unknown start", () => {
    expect(schedulePeriods({ crons: PAGES, scheduled: [], started: [], from: t("15:00"), now: t("16:30") })).toEqual([]);
    expect(schedulePeriods({ crons: PAGES, scheduled: [], started: [], from: Number.NaN, now: t("18:30") })).toEqual([]);
    const late = schedulePeriods({ crons: PAGES, scheduled: [], started: [], from: t("15:00"), now: t("17:00") });
    expect(reconcileDue(late, t("17:00"))).toBe(t("15:57"));
  });

  it("counts a scheduled run that comes after the start as a second run", () => {
    const periods = schedulePeriods({ crons: PAGES, scheduled: [t("17:40")], started: [t("15:57")], from: t("15:00"), now: t("18:30") });
    expect(dropRecord(periods)).toMatchObject({ slots: 1, scheduled: 1, started: 1, both: 1, dropped: 0, rate: 0 });
    expect(dropRecord([])).toMatchObject({ slots: 0, rate: null, newestDrop: null });
  });

  it("fills a dropped period by a green run of any event in it, and starts no filled period", () => {
    const green = (hhmm: string, event: string) => ({ created_at: new Date(t(hhmm)).toISOString(), event });
    const now = t("18:30");
    const period = { slot: t("15:57"), next: t("18:57") };
    expect(fillOf(period, [green("16:40", "workflow_dispatch")], now)?.event).toBe("workflow_dispatch");
    expect(fillOf(period, [green("18:40", "push")], now), "a run after now").toBeNull();
    const periods = schedulePeriods({ crons: PAGES, scheduled: [t("07:59")], started: [], filled: new Map([[t("15:57"), "push"]]), from: t("06:00"), now });
    expect(periods.map((p) => p.filled)).toEqual([null, null, null, "push"]);
    expect(reconcileDue(periods, now)).toBeNull();
    expect(dropRecord(periods)).toMatchObject({ dropped: 3, filled: 1, unserved: 2 });
  });

  it("takes a green push run of 12 hours or less as the fallback of a short cron, and not for a nightly or a dispatch", () => {
    const period = { slot: t("15:57"), next: t("18:57") };
    const at = (age: number, event: string) => [{ created_at: new Date(t("18:30") - age).toISOString(), event }];
    expect(fillOf(period, at(PUSH_FRESH_MS, "push"), t("18:30"))?.event).toBe("push");
    expect(fillOf(period, at(PUSH_FRESH_MS, "workflow_run"), t("18:30"))?.event).toBe("workflow_run");
    expect(fillOf(period, at(PUSH_FRESH_MS + 1000, "push"), t("18:30"))).toBeNull();
    expect(fillOf(period, at(4 * H, "workflow_dispatch"), t("18:30"))).toBeNull();
    expect(fillOf({ slot: t("03:17"), next: t("03:17") + 24 * H }, [{ created_at: "2026-11-18T02:00:00Z", event: "push" }], t("05:00"))).toBeNull();
  });

  it("finds the workflow_dispatch trigger in each form of on, and not in a comment or a job", () => {
    expect(hasDispatchTrigger("on: [push, workflow_dispatch]\n")).toBe(true);
    expect(hasDispatchTrigger("on: workflow_dispatch\n")).toBe(true);
    expect(hasDispatchTrigger("\"on\":\n  schedule:\n    - cron: '0 0 * * *'\n  workflow_dispatch:\n")).toBe(true);
    expect(hasDispatchTrigger("on:\n  workflow_dispatch:\n    inputs:\n      x: {}\n  schedule:\n    - cron: '0 0 * * *'\n")).toBe(true);
    expect(hasDispatchTrigger("on:\n  - schedule\n  - workflow_dispatch\n")).toBe(true);
    expect(hasDispatchTrigger("on:\n  schedule:\n    - cron: '0 0 * * *'\n  # workflow_dispatch:\n")).toBe(false);
    expect(hasDispatchTrigger("on:\n  schedule:\n    - cron: '0 0 * * *'\njobs:\n  a:\n    if: github.event_name == 'workflow_dispatch'\n")).toBe(false);
    expect(hasDispatchTrigger("on: [push] # workflow_dispatch\n")).toBe(false);
    expect(hasDispatchTrigger("name: x\n")).toBe(false);
  });

  it("names a run that was started by hand in its red line, and counts it as the last run", () => {
    const started = { ...run(9, "2026-11-18T17:00:00Z", "failure"), event: "workflow_dispatch" };
    const red = scheduleProblem({ ...base, runs: [started], now: Date.parse("2026-11-18T18:00:00Z") });
    expect(red?.kind).toBe("red");
    expect(red?.text).toContain("It was started by hand because GitHub made no scheduled run in its period.");
    const queued = { ...run(10, "2026-11-18T17:00:00Z", null, "queued"), event: "workflow_dispatch" };
    expect(scheduleProblem({ ...base, runs: [queued], now: Date.parse("2026-11-19T12:00:00Z") })).toBeNull();
    const late = scheduleProblem({ ...base, runs: [{ ...run(11, "2026-11-10T03:20:00Z", "success"), event: "workflow_dispatch" }], now: Date.parse("2026-11-18T18:00:00Z") });
    expect(late?.kind).toBe("missing");
    expect(late?.text).toContain("its last run, started by hand for a dropped period,");
  });
});
