// The rules of a workflow file: a start only by path, the lock file in each path filter, and the runs that cost paid minutes.
import assert from "node:assert/strict";
import { evaluateExpression } from "@mark1russell7/conventions";
import { parseYaml } from "@procedures/json";
import { test } from "vitest";
import { filterMatches, LOCK_FILE, lockFilterFaults, paidRunFaults, pathFilterFaults, startsOnNoPullRequest, type WorkflowYaml } from "./workflow-rules.js";

const parse: WorkflowYaml = (text) => parseYaml(text);
const OPTIONS = { offInputs: ["changesets", "release-window"], mutationRunners: "${{ vars.CI_RUNNERS }}" };
const CLOCK_SHIFT = ".github/workflows/test-clock-shift.yml";
/** The files of the gate "Test clock shift". */
const CLOCK_SHIFT_PATHS = ["scripts/test-clock-shift.ts", "scripts/test-clock-allow.json", CLOCK_SHIFT];

const FILTERED = `name: Test clock shift
on:
  pull_request:
    paths:
      - scripts/test-clock-shift.ts
      - scripts/test-clock-allow.json
      - .github/workflows/test-clock-shift.yml
  schedule:
    - cron: "32 7 * * 1"
jobs:
  shifted:
    uses: owner/template/.github/workflows/reusable-ci.yml@0000000000000000000000000000000000000000
`;

// Each pull request starts the run, and the job "changes" decides to skip the work.
const EACH_PULL_REQUEST = `name: Test clock shift
on:
  pull_request:
  schedule:
    - cron: "32 7 * * 1"
jobs:
  changes:
    runs-on: ubuntu-latest
    steps:
      - id: changes
        uses: owner/template/.github/actions/changes@0000000000000000000000000000000000000000
  shifted:
    needs: changes
    uses: owner/template/.github/workflows/reusable-ci.yml@0000000000000000000000000000000000000000
  test-clock-shift-ok:
    needs: [changes, shifted]
    runs-on: ubuntu-latest
    steps:
      - uses: owner/template/.github/actions/gate-summary@0000000000000000000000000000000000000000
`;

// The conventions rule gate-trigger allows this workflow by its file name (package.json, conventions.rules), so

test("the check passes the form with a path filter", () => {
  assert.deepEqual(pathFilterFaults(FILTERED, CLOCK_SHIFT_PATHS, parse), []);
});

test("the check fails on the form that starts on each pull request", () => {
  const faults = pathFilterFaults(EACH_PULL_REQUEST, CLOCK_SHIFT_PATHS, parse);
  assert.equal(faults.length, 2, faults.join("; "));
  assert.match(faults[0] ?? "", /no `paths`/);
  assert.match(faults[1] ?? "", /the job changes /);
});

test("the check fails when the path filter does not have a file of the gate", () => {
  const text = FILTERED.replace("      - scripts/test-clock-allow.json\n", "");
  assert.deepEqual(pathFilterFaults(text, CLOCK_SHIFT_PATHS, parse), ["the path filter does not have scripts/test-clock-allow.json"]);
});

test("the check fails on a text with no pull_request trigger", () => {
  assert.deepEqual(pathFilterFaults("name: x\non:\n  push:\njobs: {}\n", CLOCK_SHIFT_PATHS, parse), ["the workflow has no pull_request trigger in a mapping"]);
});

// ---------- the paid-run rules ----------

const KEPT = `name: CI
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]
  schedule:
    - cron: "57 6 * * *"
  workflow_dispatch:
concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: \${{ github.event_name == 'pull_request' }}
jobs:
  ci:
    if: github.event_name != 'pull_request' || !github.event.pull_request.draft
    uses: owner/template/.github/workflows/reusable-ci.yml@0000000000000000000000000000000000000000
    with:
      changesets: false
      release-window: false
  shard:
    if: github.event_name != 'pull_request'
    uses: owner/template/.github/workflows/reusable-ci.yml@0000000000000000000000000000000000000000
    with:
      changesets: false
      release-window: false
`;

test("the paid-run check passes the form that keeps each lever", () => {
  assert.deepEqual(paidRunFaults(KEPT, parse, OPTIONS), []);
});

test("the paid-run check fails on each lost lever", () => {
  const one = (text: string): string => {
    assert.notEqual(text, KEPT, "the fixture changes the form");
    const faults = paidRunFaults(text, parse, OPTIONS);
    assert.equal(faults.length, 1, faults.join("; "));
    return faults[0] ?? "";
  };
  const cancel = "  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n";
  const ciInputs = "      changesets: false\n      release-window: false\n  shard:";
  assert.match(one(KEPT.replace("  workflow_dispatch:\n", "  workflow_dispatch:\n  push:\n    branches: [main]\n")), /a push starts a paid run/);
  assert.match(one(KEPT.replace("    if: github.event_name != 'pull_request' || !github.event.pull_request.draft\n", "")), /the job ci runs on a draft pull request/);
  assert.match(one(KEPT.replace(cancel, "")), /does not cancel the run of its pull request/);
  assert.match(one(KEPT.replace(cancel, "  cancel-in-progress: false\n")), /does not cancel/);
  // A group of the commit or of the run is new for each push, so it cancels nothing.
  for (const context of ["github.sha", "github.run_id", "github.workflow"]) assert.match(one(KEPT.replace("ci-${{ github.ref }}", `ci-\${{ ${context} }}`)), /the concurrency group does not name the pull request/);
  for (const context of ["github.head_ref", "github.ref_name", "github.event.pull_request.number"]) assert.deepEqual(paidRunFaults(KEPT.replace("github.ref }}", `${context} }}`), parse, OPTIONS), []);
  assert.match(one(KEPT.replace(", ready_for_review]", "]")), /a draft that becomes ready gets no run/);
  assert.match(one(KEPT.replace(ciInputs, "      release-window: false\n  shard:")), /the job ci does not set changesets to false/);
  assert.match(one(KEPT.replace(ciInputs, "      changesets: false\n  shard:")), /the job ci does not set release-window to false/);
});

// The form of a weekly mutation run on own runners. With no input runners, each job stays on the runners of GitHub.
const MUTATION = `name: Mutation
on:
  schedule:
    - cron: "16 9 * * 1"
jobs:
  mutation:
    uses: owner/template/.github/workflows/reusable-mutation.yml@0000000000000000000000000000000000000000
    with:
      runners: \${{ vars.CI_RUNNERS }}
`;

test("the paid-run check passes a mutation run on own runners", () => {
  assert.deepEqual(paidRunFaults(MUTATION, parse, OPTIONS), []);
});

test("the paid-run check fails on a mutation run on the runners of GitHub", () => {
  const fault = ["the job mutation does not give ${{ vars.CI_RUNNERS }} to runners, so its mutation run bills GitHub minutes"];
  const input = "      runners: ${{ vars.CI_RUNNERS }}\n";
  assert.ok(MUTATION.includes(input), "the fixture has the input");
  assert.deepEqual(paidRunFaults(MUTATION.replace(input, "      timeout-minutes: 30\n"), parse, OPTIONS), fault);
  assert.deepEqual(paidRunFaults(MUTATION.replace(`    with:\n${input}`, ""), parse, OPTIONS), fault);
  assert.deepEqual(paidRunFaults(MUTATION.replace(input, "      runners: ''\n"), parse, OPTIONS), fault);
});

test("a dispatched run that examines the pull request does not replace the type ready_for_review", () => {
  const examined = KEPT.replace("    with:\n", "    permissions:\n      contents: read\n      pull-requests: read\n    with:\n      pull-request-private: true\n");
  assert.notEqual(examined, KEPT, "the fixture changes the form");
  assert.deepEqual(paidRunFaults(examined, parse, OPTIONS), []);
  assert.deepEqual(paidRunFaults(examined.replace(", ready_for_review]", "]"), parse, OPTIONS), ["a draft that becomes ready gets no run: the pull request trigger has no type ready_for_review"]);
});

test("a job starts on no pull request only when a joined term of its condition is false there", () => {
  for (const condition of ["github.event_name != 'pull_request'", "${{ github.event_name != 'pull_request' }}", "${{ !cancelled() && github.event_name != 'pull_request' && needs.carry.outputs.shards != '1' }}", "github.event_name == 'workflow_dispatch' && inputs.carry"])
    assert.equal(startsOnNoPullRequest(condition), true, condition);
  for (const condition of ["", "!cancelled()", "github.event_name == 'pull_request'", "!cancelled() || github.event_name != 'pull_request'", "!(inputs.carry && github.event_name != 'pull_request' && inputs.x)", "contains('github.event_name', 'x') && github.event_name != 'pull_request'"])
    assert.equal(startsOnNoPullRequest(condition), false, condition);
});

test("a trigger with no types runs on each push, so a job that skips a draft needs the type ready_for_review", () => {
  const noTypes = KEPT.replace("    types: [opened, synchronize, reopened, ready_for_review]\n", "");
  assert.deepEqual(paidRunFaults(noTypes, parse, OPTIONS), ["a draft that becomes ready gets no run: the pull request trigger has no type ready_for_review"]);
});

test("a run on a label is an explicit request, so the rules of each push do not apply to it", () => {
  const bench = `name: Vitest bench
on:
  pull_request:
    types: [labeled]
jobs:
  bench:
    if: \${{ github.event.label.name == 'bench' }}
    uses: owner/template/.github/workflows/reusable-ci.yml@0000000000000000000000000000000000000000
    with:
      changesets: false
      release-window: false
`;
  assert.deepEqual(paidRunFaults(bench, parse, OPTIONS), []);
  assert.equal(paidRunFaults(bench.replace("[labeled]", "[labeled, synchronize]"), parse, OPTIONS).length, 2, "a type of each push brings the concurrency and the draft rules back");
});

const SHA = "0000000000000000000000000000000000000000";
// A required gate in the form of CI.md of the template, "A gate with paths": the action changes decides, and the summary job is always there.
const REQUIRED_GATE = (paths: string) => `name: Speed
on:
  pull_request:
jobs:
  changes:
    runs-on: ubuntu-latest
    steps:
      - id: changes
        uses: owner/template/.github/actions/changes@${SHA}
        with:
          paths: |
${paths
  .split("\n")
  .map((line) => `            ${line}`)
  .join("\n")}
      - id: pass
        uses: owner/template/.github/actions/pass-stamp@${SHA}
        with:
          mode: check
          paths: |
${paths
  .split("\n")
  .map((line) => `            ${line}`)
  .join("\n")}
`;
const GATE_PATHS = "packages/core/src/**\nscripts/bench.ts\n.github/workflows/speed.yml";

test("a required gate with a path input that leaves out the lock file passes by skip on a dependency update", () => {
  const faults = lockFilterFaults(REQUIRED_GATE(GATE_PATHS), parse);
  assert.equal(faults.length, 2, faults.join("; "));
  assert.match(faults[0] ?? "", /passes by skip.*action changes in the job changes does not have pnpm-lock\.yaml/);
  assert.match(faults[1] ?? "", /action pass-stamp/);
});

test("the same required gate with the lock file in its path input has no fault", () => {
  assert.deepEqual(lockFilterFaults(REQUIRED_GATE(`${GATE_PATHS}\npnpm-lock.yaml`), parse), []);
  assert.deepEqual(lockFilterFaults(REQUIRED_GATE(`${GATE_PATHS}\n**/*.yaml`), parse), []);
});

test("a negated pattern after the lock file takes it out again", () => {
  assert.equal(lockFilterFaults(REQUIRED_GATE(`pnpm-lock.yaml\n!pnpm-lock.yaml\n${GATE_PATHS}`), parse).length, 2);
});

test("a schedule trigger does not cover a required gate", () => {
  const text = REQUIRED_GATE(GATE_PATHS).replace("  pull_request:\n", '  pull_request:\n  schedule:\n    - cron: "5 8 * * 1"\n');
  assert.equal(lockFilterFaults(text, parse).length, 2);
});

test("a path filter of a workflow that is not a required check needs the lock file or a schedule", () => {
  assert.deepEqual(lockFilterFaults(FILTERED.replace(/  schedule:\n    - cron: "32 7 \* \* 1"\n/, ""), parse), [
    "a dependency update starts no run: the path filter of the pull_request trigger does not have pnpm-lock.yaml, and the workflow has no schedule trigger",
  ]);
  assert.deepEqual(lockFilterFaults(FILTERED, parse), []);
  assert.deepEqual(lockFilterFaults(FILTERED.replace("      - scripts/test-clock-allow.json\n", "      - pnpm-lock.yaml\n").replace(/  schedule:\n    - cron: "32 7 \* \* 1"\n/, ""), parse), []);
});

test("a workflow that starts on each pull request, or that gives no paths to its action, has no fault", () => {
  assert.deepEqual(lockFilterFaults("name: x\non:\n  pull_request:\njobs: {}\n", parse), []);
  assert.deepEqual(lockFilterFaults(EACH_PULL_REQUEST, parse), []);
});

test("the pattern match reads * ** ? and ! as GitHub reads them", () => {
  assert.equal(filterMatches(["pnpm-lock.yaml"], "pnpm-lock.yaml"), true);
  assert.equal(filterMatches(["*.yaml"], "pnpm-lock.yaml"), true);
  assert.equal(filterMatches(["*.yaml"], "packages/a/pnpm-lock.yaml"), false);
  assert.equal(filterMatches(["**/pnpm-lock.yaml"], "packages/a/pnpm-lock.yaml"), true);
  assert.equal(filterMatches(["**", "!**.yaml"], "pnpm-lock.yaml"), false);
  assert.equal(filterMatches(["pnpm-lock-yaml"], "pnpm-lock.yaml"), false);
});

test("the pattern match counts the character before ? and +, and reads a set and an escaped character", () => {
  // The examples of the filter pattern cheat sheet of GitHub.
  assert.deepEqual(["page.js", "page.jsx", "page.jsxx"].map((file) => filterMatches(["*.jsx?"], file)), [true, true, false]);
  assert.equal(filterMatches(["pnpm-lock.yam?"], "pnpm-lock.yaml"), false);
  assert.deepEqual(["v1", "v22", "v"].map((file) => filterMatches(["v[0-9]+"], file)), [true, true, false]);
  assert.deepEqual(["a+b", "aab"].map((file) => filterMatches(["a\\+b"], file)), [true, false]);
  assert.equal(filterMatches(["?a"], "?a"), true);
  assert.deepEqual(["[a", "[]", "a]"].map((name) => filterMatches([name], name)), [true, true, true]);
  assert.deepEqual(["a", "b", "ab", "["].map((file) => filterMatches(["[ab]"], file)), [true, true, false, false]);
  assert.deepEqual(["a.b", "axb"].map((file) => filterMatches(["a.b"], file)), [true, false]);
  assert.deepEqual(["x**/a", "x/b/a"].map((file) => filterMatches(["x**/a"], file)), [true, true]);
  assert.equal(filterMatches(["a\\"], "a\\"), true);
  assert.deepEqual(["docs/a/x.md", "docs/x.md", "docs.x.md"].map((file) => filterMatches(["docs/**/*.md"], file)), [true, true, false]);
});

test("a text that is no mapping and a workflow with one event have their own answers", () => {
  for (const faults of [pathFilterFaults("- a\n", [], parse), lockFilterFaults("a\n", parse), paidRunFaults("1\n", parse)]) assert.deepEqual(faults, ["the workflow is not a YAML mapping"]);
  assert.deepEqual(paidRunFaults("on: push\njobs: {}\n", parse), ["a push starts a paid run: the workflow has a push trigger"]);
  assert.equal(paidRunFaults("on: [push, pull_request]\njobs:\n  a: 1\n", parse).length, 3);
});

test("the path rule reads the patterns of the filter, and not only the names", () => {
  const filtered = (...paths: string[]): string => `on:\n  pull_request:\n    paths:\n${paths.map((path) => `      - "${path}"\n`).join("")}jobs: {}\n`;
  assert.deepEqual(pathFilterFaults(filtered("scripts/**"), ["scripts/a.ts", "scripts/b/c.ts"], parse), []);
  assert.deepEqual(pathFilterFaults(filtered("scripts/**", "!scripts/a.ts"), ["scripts/a.ts"], parse), ["the path filter does not have scripts/a.ts"]);
  assert.deepEqual(pathFilterFaults("on:\n  pull_request:\n    paths: scripts/a.ts\njobs: {}\n", ["scripts/a.ts"], parse), []);
});

test("the rules find an action with no version, and take the names of the caller", () => {
  const using = (uses: string): string => `on:\n  pull_request:\n    paths: [a.ts]\njobs:\n  changes:\n    steps:\n      - uses: ${uses}\n        with:\n          paths: a.ts\n`;
  const jobOfItsOwn = ["the job changes reads the changed paths in a job of its own, which bills one minute on each run"];
  assert.deepEqual(pathFilterFaults(using("./.github/actions/changes"), ["a.ts"], parse), jobOfItsOwn);
  assert.deepEqual(pathFilterFaults(using("./.github/actions/changes-of"), ["a.ts"], parse), []);
  assert.deepEqual(pathFilterFaults(using("dorny/paths-filter@v3"), ["a.ts"], parse, { changesAction: "dorny/paths-filter" }), jobOfItsOwn);
  const byStep = (text: string, names?: object): number => lockFilterFaults(text, parse, LOCK_FILE, names).filter((fault) => fault.includes("passes by skip")).length;
  assert.equal(byStep(using("./.github/actions/changes")), 1);
  assert.equal(byStep(using("dorny/paths-filter@v3")), 0);
  assert.equal(byStep(using("dorny/paths-filter@v3"), { pathActions: ["/paths-filter"] }), 1);
  const ci = "on: {}\njobs:\n  ci:\n    uses: o/r/.github/workflows/gate.yml@v1\n";
  assert.equal(paidRunFaults(ci, parse, { offInputs: ["bench"], names: { ciWorkflow: "/gate.yml" } }).length, 1);
  assert.equal(paidRunFaults(ci, parse, { offInputs: ["bench"] }).length, 0);
});

test("a pattern with a range that goes down is a fault, and not an error", () => {
  assert.equal(filterMatches(["src/[z-a].ts", "src/[a-c].ts"], "src/b.ts"), true);
  assert.equal(filterMatches(["src/[z-a].ts"], "src/b.ts"), false);
  const faults = lockFilterFaults('on:\n  pull_request:\n    paths: ["src/[z-a].ts", pnpm-lock.yaml]\njobs: {}\n', parse);
  assert.deepEqual(faults, ["GitHub does not accept the path pattern src/[z-a].ts: a range of a set goes down"]);
});

test("a pattern with many stars gives its answer at once", () => {
  const pattern = "*a".repeat(30);
  const started = performance.now();
  assert.equal(filterMatches([pattern], "a".repeat(200) + "b"), false);
  assert.equal(filterMatches([pattern], "a".repeat(200)), true);
  assert.ok(performance.now() - started < 2_000, "the match does not take exponential time");
});

test("the lock rule reads paths-ignore and the trigger pull_request_target", () => {
  const faults = (trigger: string): string[] => lockFilterFaults(`on:\n  ${trigger}\njobs: {}\n`, parse);
  assert.equal(faults("pull_request: { paths-ignore: ['*.yaml'] }").length, 1);
  assert.match(faults("pull_request: { paths-ignore: ['*.yaml'] }")[0]!, /pull_request trigger ignores pnpm-lock\.yaml/);
  assert.equal(faults("pull_request: { paths-ignore: ['*.md'] }").length, 0);
  assert.match(faults("pull_request_target: { paths: [src/**] }")[0]!, /pull_request_target trigger does not have pnpm-lock\.yaml/);
});

/** A private workflow with one job and its condition. */
const conditional = (condition: string, cancel = "true", on = "pull_request: { types: [opened, synchronize, ready_for_review] }"): string =>
  `on:\n  ${on}\nconcurrency:\n  group: ci-\${{ github.ref }}\n  cancel-in-progress: ${cancel}\njobs:\n  a:\n    if: "${condition}"\n    runs-on: x\n`;
const DRAFT_FAULT = "the job a runs on a draft pull request: its condition does not skip a draft";

// Each condition with its faults on a draft. The two readers, by text and by value, give the same answer.
const CONDITIONS: ReadonlyArray<readonly [condition: string, runsOnDraft: boolean]> = [
  ["github.event.pull_request.draft == false", false],
  ["!github.event.pull_request.draft", false],
  ["!github.event.pull_request.draft && github.actor != 'x'", false],
  ["github.event.pull_request.draft == false || github.event_name == 'push'", false],
  ["github.event.pull_request.draft == false || github.event_name == 'pull_request'", true],
  ["github.event.pull_request.draft == false || github.actor == 'x'", true],
  ["github.event_name != 'pull_request'", false],
  ["github.event_name != 'push'", true],
  ["always()", true],
];

test("a draft test counts only when the whole condition is false for a draft", () => {
  for (const [condition, runsOnDraft] of CONDITIONS) {
    for (const evaluate of [undefined, evaluateExpression]) {
      assert.deepEqual(paidRunFaults(conditional(condition), parse, { evaluate }), runsOnDraft ? [DRAFT_FAULT] : [], `${condition} (${evaluate === undefined ? "text" : "value"})`);
    }
  }
});

test("a job starts on no pull request only when its condition is false for each event of the workflow", () => {
  const onNone = (condition: string, events?: readonly string[]): boolean[] => [undefined, evaluateExpression].map((evaluate) => startsOnNoPullRequest(condition, { evaluate, events }));
  assert.deepEqual(onNone("github.event_name == 'push' || github.event_name == 'schedule'"), [true, true]);
  assert.deepEqual(onNone("github.event_name == 'push' || github.event_name == 'pull_request'"), [false, false]);
  assert.deepEqual(onNone("github.event_name != 'pull_request'", ["pull_request", "pull_request_target"]), [false, false]);
  assert.deepEqual(onNone("github.event_name == 'push' && (github.ref == 'x' || github.ref == 'y')"), [false, true]);
});

test("the group must cancel on a pull request, and not on each other event", () => {
  const missing = "a newer push does not cancel the run of its pull request: the workflow has no concurrency with cancel-in-progress for a pull request";
  const draft = "github.event.pull_request.draft == false";
  for (const evaluate of [undefined, evaluateExpression]) {
    const faults = (cancel: string, on?: string): string[] => paidRunFaults(conditional(draft, `"${cancel}"`, on), parse, { evaluate });
    assert.deepEqual(faults("${{ github.event_name == 'pull_request' }}"), []);
    assert.deepEqual(faults("${{ github.event_name != 'push' }}"), []);
    assert.deepEqual(faults("${{ github.event_name != 'pull_request' }}"), [missing]);
    assert.deepEqual(faults("${{ github.event_name == 'pull_request' }}", "pull_request_target: { types: [opened, synchronize, ready_for_review] }"), [missing]);
  }
});
