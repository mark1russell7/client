/**
 * The procedures of @procedures/gh as data. Importing this file registers nothing.
 *
 * Each procedure but six runs the GitHub CLI (`gh`) through `shell.run`, with an argument list and
 * no shell (roadmap R42). `gh.pr.ref`, `gh.call.parse`, `gh.fault.kind` and `gh.workflow.faults` are pure functions of their
 * input. `gh.run.change` reads the environment of a step of GitHub Actions, and a root of the files refuses it.
 * `gh.status.incidents` reads the status page of GitHub over HTTP. The reads declare `reads: ["network"]`. The procedures that make or change
 * something on GitHub declare `writes: ["network"]`. `gh.run.download` writes files, so it
 * declares `writes: ["fs"]`.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/gh
 */

import * as z from "zod";
import { definePackage, type AnyProcedure, type Effects, type FsRootRules, type ProcedureModule, createProcedure, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { ghPrList } from "./procedures/gh/pr/list.js";
import { ghPrView } from "./procedures/gh/pr/view.js";
import { ghPrRef } from "./procedures/gh/pr/ref.js";
import { ghPrChecks } from "./procedures/gh/pr/checks.js";
import { ghPrCommits } from "./procedures/gh/pr/commits.js";
import { ghPrVerdict } from "./procedures/gh/pr/verdict.js";
import { ghPrStacks } from "./procedures/gh/pr/stacks.js";
import { ghPrRestack } from "./procedures/gh/pr/restack.js";
import { ghPrHotSpots } from "./procedures/gh/pr/hot-spots.js";
import { ghCallParse } from "./procedures/gh/call/parse.js";
import { ghRunSkips } from "./procedures/gh/run/skips.js";
import { ghRunHeadMinutes } from "./procedures/gh/run/head-minutes.js";
import { ghRunChange } from "./procedures/gh/run/change.js";
import { ghWorkflowFaults } from "./procedures/gh/workflow/faults.js";
import { ghWorkflowGroup } from "./procedures/gh/workflow/group.js";
import { ghWorkflowSchedule } from "./procedures/gh/workflow/schedule.js";
import { PULL_COMMITS_MAX } from "./states.js";
import { ghPrCreate } from "./procedures/gh/pr/create.js";
import { ghPrMergeable } from "./procedures/gh/pr/mergeable.js";
import { ghPrBehind } from "./procedures/gh/pr/behind.js";
import { BEHIND_MERGE_CODES } from "./behind-merge.js";
import { ghCommitPulls } from "./procedures/gh/commit/pulls.js";
import { ghCommitRollup } from "./procedures/gh/commit/rollup.js";
import { ghCommitChecks } from "./procedures/gh/commit/checks.js";
import { ghCommitRun } from "./procedures/gh/commit/run.js";
import { ghStatusIncidents } from "./procedures/gh/status/incidents.js";
import { ghAccountLogin } from "./procedures/gh/account/login.js";
import { ghAccountRepos } from "./procedures/gh/account/repos.js";
import { ghRunList } from "./procedures/gh/run/list.js";
import { ghRunView } from "./procedures/gh/run/view.js";
import { ghRunRerun } from "./procedures/gh/run/rerun.js";
import { ghReleaseList } from "./procedures/gh/release/list.js";
import { ghReleaseView } from "./procedures/gh/release/view.js";
import { ghIssueList } from "./procedures/gh/issue/list.js";
import { ghIssueView } from "./procedures/gh/issue/view.js";
import { ghIssueCreate } from "./procedures/gh/issue/create.js";
import { ghIssueComment } from "./procedures/gh/issue/comment.js";
import { ghWorkflowRun } from "./procedures/gh/workflow/run.js";
import { ghRunDownload } from "./procedures/gh/run/download.js";
import { ghRunLog } from "./procedures/gh/run/log.js";
import { ghFaultKind } from "./procedures/gh/fault/kind.js";
import { READ_FAULT_KINDS } from "./read-fault.js";
import { COMMIT_PATTERN, FULL_COMMIT_PATTERN, LOGIN_PATTERN, REPO_PATTERN } from "./ref-patterns.js";
import { ghRunMerged } from "./procedures/gh/run/merged.js";
import { ghRunTests } from "./procedures/gh/run/tests.js";
import { ghRunWaiting } from "./procedures/gh/run/waiting.js";
import { ghApi } from "./procedures/gh/api.js";

/** A pure function of the input: it runs no command and sends no request. */
const PURE: Effects = { reads: [], writes: [] };
/** A read of GitHub: it changes nothing. */
const READS: Effects = { reads: ["network"], writes: [] };
/** A write to GitHub that makes something new: not destructive, and a second call makes a second one. */
const MAKES: Effects = { reads: ["network"], writes: ["network"], destructive: false, idempotent: false };
/** A download from GitHub into files of the host. gh does not replace a file that exists, so it is not destructive. */
const DOWNLOADS: Effects = { reads: ["network"], writes: ["fs"], destructive: false, idempotent: false };
/**
 * Any call of the GitHub API. The method is an input, and a procedure that writes by an input
 * declares the writes (CAPABILITIES-2026-10, decision 14). PUT and DELETE can replace or remove
 * data, so the declaration keeps the default: destructive. The temporary file of a body is not
 * a file of the host that the call changes.
 */
const CALLS_API: Effects = { reads: ["network"], writes: ["network"] };

/**
 * The rule of each gh procedure under a root of the files (roadmap R33, tracker item O36): gh runs
 * in a working folder of the root, and its nested `shell.run` is the call of a confined procedure.
 * Under a root, the git of gh finds no repository (`runGh`), so a call gives `repo`.
 */
const IN_A_ROOT: FsRootRules = { cwd: "cwd" };

/** The rule of `gh.run.download`: the folder `dir` of the files starts at the working folder, in the root. */
const DOWNLOAD_IN_A_ROOT: FsRootRules = { cwd: "cwd", names: ["dir"] };

const common = {
  repo: z.string().regex(REPO_PATTERN, "owner/name").optional().describe("The repository as owner/name (default: the repository of the folder)"),
  cwd: z.string().optional().describe("The folder where gh runs"),
  timeoutMs: z.number().int().min(1).optional().describe("The time limit of the command, in milliseconds"),
};
/** The input of a read that GitHub answers late: the most reads and the wait between them. */
const late = {
  ...common,
  reads: z.number().int().min(1).max(60).optional().describe("The most reads (default 5)"),
  waitMs: z.number().int().min(0).max(600_000).optional().describe("The wait between two reads, in milliseconds (default 10000)"),
  limitMs: z.number().int().min(0).max(3_600_000).optional().describe("The most time from the event to the last read, in milliseconds (default no limit)"),
  ageMs: z.number().int().min(0).optional().describe("The time from the event to this call, in milliseconds (default 0): a caller that reads one time in each of its rounds gives it with limitMs"),
  incidents: z.boolean().optional().describe("Read the incidents of GitHub from its status page when GitHub gave no answer (default false)"),
};
/** The input of a read of an account: it names no repository. */
const account = { cwd: common.cwd, timeoutMs: common.timeoutMs };
const login = z.string().regex(LOGIN_PATTERN, "a login of GitHub").optional();
/** The output of a read that GitHub answers late: the reads, and the incident that explains a late fact. */
const lateOutput = {
  reads: z.number().describe("The reads that the procedure made"),
  at: z.array(z.number()).describe("The time of each read, in milliseconds from the event. The first read is at ageMs"),
  incident: z
    .object({
      name: z.string().describe("The name of the incident"),
      url: z.string().describe("The page of the incident"),
      open: z.boolean().describe("False when GitHub ended the incident some minutes ago"),
    })
    .optional()
    .describe("The incident of the state incident"),
};
const LATE_STATES = "not-yet: the time limit is not over. incident: GitHub has an incident. unknown: GitHub gave no answer. None of them is a no";
const limit = z.number().int().min(1).max(1000).optional().describe("The most items (default 30)");
const list = z.object({ items: z.array(z.record(z.string(), z.unknown())).describe("The JSON objects that gh gives") });
const cut = z.boolean().describe("True when GitHub has more items than the limit of the call");
/** The output of a list that the limit of the call can cut. */
const cutList = list.extend({ cut });
/** A workflow run: the fields that the procedures ask for. Each other field of gh passes as it is. */
const runItem = z.looseObject({
  databaseId: z.number().optional().describe("The id of the run"),
  workflowName: z.string().optional().describe("The name of the workflow"),
  displayTitle: z.string().optional().describe("The title of the run"),
  headBranch: z.string().optional().describe("The branch of the run"),
  headSha: z.string().optional().describe("The commit of the run"),
  event: z.string().optional().describe("The event that started the run"),
  status: z.string().optional().describe("The state, for example queued, in_progress or completed"),
  conclusion: z.string().nullable().optional().describe("The conclusion, for example success or failure. It is an empty text while the run is open"),
  url: z.string().optional().describe("The page of the run"),
  createdAt: z.string().optional().describe("The time when GitHub made the run"),
  updatedAt: z.string().optional().describe("The time of the last change"),
  jobs: z.array(z.record(z.string(), z.unknown())).optional().describe("The jobs of the run. Only gh.run.view gives them"),
});
const item = z.object({ item: z.record(z.string(), z.unknown()).describe("The JSON object that gh gives") });
const created = z.object({ url: z.string().describe("The URL of what gh made") });

/** The context that a handler gets. */
type Ctx = Parameters<typeof ghPrList>[1];

/** This type is `T` with each optional field as a necessary one, at each depth. */
type Whole<T> = T extends readonly (infer E)[] ? Whole<E>[] : T extends object ? { [K in keyof T]-?: Whole<Exclude<T[K], undefined>> } : T;

/**
 * This type is `unknown` when a schema and the type of a handler have the same fields. Without it, an optional field that only one of them
 * has compiles, and the schema then drops the value of the field.
 */
type SameFields<Schema, Type> = [Whole<Schema>] extends [Whole<Type>] ? ([Whole<Type>] extends [Whole<Schema>] ? unknown : "the schema has a field that the type does not have") : "the type has a field that the schema does not have";

/** One procedure of this package. Each one runs gh through shell.run, and declares it. A procedure that writes files gives its own rule of the root. */
function gh<I, O, TI, TO>(
  path: string[],
  description: string,
  input: z.ZodType<I>,
  output: z.ZodType<O>,
  effects: Effects,
  handler: ((input: TI, ctx: Ctx) => Promise<TO>) & ((input: NoInfer<I>, ctx: Ctx) => Promise<NoInfer<O>>) & SameFields<NoInfer<I>, NoInfer<TI>> & SameFields<NoInfer<O>, NoInfer<TO>>,
  args: string[] = [],
  fsRoot: FsRootRules = IN_A_ROOT,
): AnyProcedure {
  const run: (input: I, ctx: Ctx) => Promise<O> = handler;
  return createProcedure()
    .path(path)
    .input(input)
    .output(output)
    .meta({ description, args, shorts: {}, output: "json", effects, calls: ["shell.run"], fsRoot })
    .handler(run)
    .build();
}

/** The procedure `gh.pr.ref`. It does not run gh, so it declares no call of shell.run. */
const prRef = createProcedure()
  .path(["gh", "pr", "ref"])
  .input(z.object({ text: z.string().min(1).describe("The ref: 12, #12, owner/name#12, or the URL of the pull request") }))
  .output(
    z.object({
      ref: z
        .object({ repo: z.string().optional().describe("The repository as owner/name, in lower case"), number: z.number().int().describe("The number") })
        .optional()
        .describe("The ref (absent when the text is not a ref)"),
      forms: z
        .object({
          number: z.string().optional().describe("12"),
          hash: z.string().optional().describe("#12"),
          short: z.string().optional().describe("owner/name#12, when the text names the repository"),
          url: z.string().optional().describe("The URL of the page, when the text names the repository"),
        })
        .optional()
        .describe("The ref in each form"),
    }),
  )
  .meta({ description: "Read the ref of a pull request from a text, and write it in each form", args: ["text"], shorts: {}, output: "json", effects: PURE })
  .handler(ghPrRef)
  .build();

/** The procedure `gh.fault.kind`. It is a pure function of its input. */
const faultKind = createProcedure()
  .path(["gh", "fault", "kind"])
  .input(
    z.object({
      code: z.number().int().nullable().describe("The exit code of the command, or null when it did not start or passed its time limit"),
      stdout: z.string().optional().describe("The standard output of the command"),
      stderr: z.string().optional().describe("The error output of the command"),
    }),
  )
  .output(
    z.object({
      fault: z
        .object({
          kind: z.enum(READ_FAULT_KINDS).describe("The kind of the fault"),
          text: z.string().describe("The last line of the output, of 200 characters or less"),
          away: z.boolean().describe("True when GitHub or the link to it is away. Such a fault is not a fault of the program that reads"),
        })
        .optional()
        .describe("The fault (absent when the command passed)"),
    }),
  )
  .meta({ description: "Tell why a gh or git command did not read from GitHub: a time limit, a rate limit, a 5xx or a 4xx status, no link or a cut answer", args: [], shorts: {}, output: "json", effects: PURE })
  .handler(ghFaultKind)
  .build();

/** The procedure `gh.call.parse`. It reads the words of a command and does not run it, so it declares no call of shell.run. */
const callParse = createProcedure()
  .path(["gh", "call", "parse"])
  .input(z.object({ words: z.array(z.string()).min(1).describe("The words after gh. The first one is api") }))
  .output(
    z.object({
      endpoint: z.string().optional().describe("The endpoint as it is in the words"),
      method: z.string().describe("The method that gh sends: the method of the words, else POST with a field or an input, else GET"),
      fields: z
        .array(
          z.object({
            flag: z.string().describe("The flag of the field: -f, -F, --raw-field or --field"),
            name: z.string().describe("The name, or an empty text for a field with no ="),
            value: z.string().describe("The value"),
            word: z.number().describe("The position of the word with the value: api is word 1"),
          }),
        )
        .describe("The fields of the call"),
      input: z.string().optional().describe("The value of --input: a file, or - for stdin"),
    }),
  )
  .meta({ description: "Read the endpoint, the method and the fields from the words of a gh api command, and do not run it", args: [], shorts: {}, output: "json", effects: PURE })
  .handler(ghCallParse)
  .build();

/** The procedure `gh.workflow.faults`. It is a pure function of its input. */
const workflowFaults = createProcedure()
  .path(["gh", "workflow", "faults"])
  .input(
    z.object({
      text: z.string().min(1).describe("The text of the workflow file"),
      rules: z.array(z.enum(["path", "lock", "paid"])).min(1).optional().describe("path: a pull request starts the workflow only by path. lock: each path filter has the lock file. paid: a push, a draft and a replaced commit cost no run (default lock)"),
      paths: z.array(z.string()).optional().describe("For path: the files that the path filter must have"),
      lock: z.string().min(1).optional().describe("For lock: the lock file (default pnpm-lock.yaml)"),
      offInputs: z.array(z.string()).optional().describe("For paid: the inputs that each call of reusable-ci.yml sets to false"),
      mutationRunners: z.string().optional().describe("For paid: the value of the input runners of each call of reusable-mutation.yml"),
    }),
  )
  .output(
    z.object({
      faults: z.array(z.object({ rule: z.enum(["path", "lock", "paid"]).describe("The rule"), text: z.string().describe("The fault") })).describe("The faults. An empty list means that the file keeps the rules"),
    }),
  )
  .meta({ description: "Find the faults of a GitHub Actions workflow file that cost runner minutes or let a gate pass by skip. The rule paid reads each expression when @mark1russell7/conventions is installed", args: ["text"], shorts: {}, output: "json", effects: PURE })
  .handler(ghWorkflowFaults)
  .build();

/** The procedure `gh.run.change`. It reads the environment, the event file and git of its own process, so it runs in a step of a workflow. */
const runChange = createProcedure()
  .path(["gh", "run", "change"])
  .input(
    z.object({
      cwd: z.string().optional().describe("The folder of the checkout, where git runs"),
      live: z.boolean().optional().describe("Read the body of now from the GitHub API with GH_TOKEN or GITHUB_TOKEN of the step"),
      variables: z
        .object({
          pullRequest: z.string().min(1).describe("The variable with the path of a JSON file that has the number and the body of the pull request"),
          base: z.string().min(1).describe("The variable with the tip of the base branch"),
        })
        .optional()
        .describe("The names of the two variables of a dispatched run. The default is CONVENTIONS_PULL_REQUEST and CONVENTIONS_BASE"),
    }),
  )
  .output(
    z.object({
      change: z
        .object({
          number: z.number().describe("The number of the pull request"),
          body: z.string().describe("The body of the pull request"),
          from: z.string().describe("The commit where the diff to HEAD starts"),
          dispatched: z.boolean().describe("True when the checkout is the head of the branch and not a merge commit"),
        })
        .optional()
        .describe("The change (absent for a run with no change to HEAD)"),
      reason: z.enum(["no-run", "base-checkout", "merge-queue", "other-event"]).optional().describe("The reason that the run has no change"),
      source: z.enum(["live", "event"]).optional().describe("The source of the body"),
      note: z.string().optional().describe("The reason that a live read gives the body of the event"),
    }),
  )
  .meta({ description: "The pull request and the start of the diff that this run of GitHub Actions examines", args: [], shorts: {}, output: "json", effects: { reads: ["env", "fs", "network"], writes: [] }, fsRoot: { refuse: "it reads the event file that the environment of the host names" } })
  .handler(ghRunChange)
  .build();

const incident = z.object({
  name: z.string().describe("The name of the incident"),
  start: z.number().describe("The start, in milliseconds from the epoch"),
  end: z.number().describe("The end, or the time of the read for an open incident"),
  url: z.string().describe("The page of the incident"),
  open: z.boolean().describe("True while the incident has no end"),
});

/** The procedure `gh.status.incidents`. It reads the status page of GitHub over HTTP with no token, so it starts no gh. */
const statusIncidents = createProcedure()
  .path(["gh", "status", "incidents"])
  .input(z.object({ services: z.array(z.string().min(1).max(60)).min(1).max(20).optional().describe("The words that name the services (default Actions and Pages)") }))
  .output(
    z.object({
      incidents: z.array(incident).describe("The recent incidents of the services, open and resolved"),
      current: incident.nullable().describe("The incident of now, from 30 minutes before its start to 15 minutes after its end"),
    }),
  )
  .meta({ description: "The recent incidents of GitHub from its status page, and the incident of now", args: [], shorts: {}, output: "json", effects: READS })
  .handler(ghStatusIncidents)
  .build();

/** The file name of a workflow. It goes into a path of the API, so it has no separator. */
const workflowFile = z.string().regex(/^[\w.-]+\.ya?ml$/, "a file name, for example ci.yml").describe("The file name of the workflow, for example ci.yml");
const fateCount = z.object({
  runs: z.number().describe("The count of the runs"),
  minutes: z.number().describe("The started minutes of their jobs"),
  weekMinutes: z.number().describe("The minutes of 7 days at the pace of the window"),
});
const groupRun = z.object({
  run: z.number().describe("The id of the run"),
  url: z.string().describe("The page of the run"),
  status: z.string().describe("pending, queued, waiting, requested or in_progress"),
  event: z.string().describe("The event that started the run"),
  branch: z.string().describe("The branch of the run"),
  sha: z.string().describe("The commit of the run"),
});

const pullText = z.string().min(1).describe("The number, the branch or the URL of the pull request");
const argv = z.array(z.string());

const procedures: AnyProcedure[] = [
  prRef,
  faultKind,
  callParse,
  workflowFaults,
  runChange,
  gh(
    ["gh", "pr", "list"],
    "The pull requests of a repository",
    z.object({
      ...common,
      state: z.enum(["open", "closed", "merged", "all"]).optional().describe("The state (default open)"),
      author: z.string().optional().describe("Only the pull requests of this author"),
      base: z.string().optional().describe("Only the pull requests into this branch"),
      head: z.string().optional().describe("Only the pull requests from this branch"),
      search: z.string().optional().describe("A search of GitHub"),
      limit,
    }),
    cutList,
    READS,
    ghPrList,
  ),
  gh(["gh", "pr", "view"], "One pull request", z.object({ ...common, pr: z.string().min(1).describe("The number, the branch or the URL of the pull request") }), item, READS, ghPrView, ["pr"]),
  gh(["gh", "pr", "checks"], "The checks of a pull request", z.object({ ...common, pr: z.string().min(1).describe("The number, the branch or the URL of the pull request") }), list, READS, ghPrChecks, ["pr"]),
  gh(
    ["gh", "pr", "commits"],
    "The newest commits of a pull request: the id, the count of parents, the committer time and the author of each one",
    z.object({
      ...common,
      repo: common.repo.unwrap().describe("The repository as owner/name"),
      pr: z.number().int().min(1).describe("The number of the pull request"),
      last: z.number().int().min(1).max(PULL_COMMITS_MAX).optional().describe(`The most commits, the newest ones (default ${PULL_COMMITS_MAX})`),
    }),
    z.object({
      total: z.number().describe("The count of all the commits of the pull request"),
      commits: z
        .array(
          z.object({
            oid: z.string().describe("The full commit id"),
            headline: z.string().optional().describe("The first line of the message"),
            parents: z.number().describe("The count of the parents: a merge commit has 2 or more"),
            committedAt: z.string().describe("The committer time, in ISO 8601"),
            author: z
              .object({ name: z.string().nullable().describe("The name of the author"), login: z.string().nullable().describe("The GitHub login, or null when GitHub knows no account") })
              .describe("The author of the commit"),
          }),
        )
        .describe("The commits in the order of GitHub: the last one is the head"),
    }),
    READS,
    ghPrCommits,
    ["pr"],
  ),
  gh(
    ["gh", "pr", "verdict"],
    "The verdict of the checks of a pull request. Only the newest run of each workflow counts, so a cancelled run with a later green run is not red",
    z.object({ ...common, pr: pullText }),
    z.object({
      pr: z.number().describe("The number of the pull request"),
      head: z.string().describe("The head commit that the checks belong to"),
      verdict: z.enum(["passed", "failed", "pending", "no-read", "none"]).describe("no-read: a check has a state that the reader does not know. none: the head has no check"),
      failed: z.array(z.string()).describe("The names of the newest checks that failed"),
      pending: z.array(z.string()).describe("The names of the newest checks that are not complete"),
      unread: z.number().describe("The count of the checks that the reader does not know"),
      superseded: z.number().describe("The count of the checks of an older run of the same workflow"),
      cancelledCopies: z.number().describe("The count of the cancelled checks in superseded"),
    }),
    READS,
    ghPrVerdict,
    ["pr"],
  ),
  gh(
    ["gh", "pr", "stacks"],
    "The open pull requests as stacks. The base of a child is the branch of its parent",
    z.object(common),
    z.object({
      items: z
        .array(
          z.object({
            pr: z.number().describe("The number of the pull request"),
            branch: z.string().describe("The head branch"),
            base: z.string().describe("The base branch"),
            title: z.string().describe("The title"),
            draft: z.boolean().describe("True for a draft"),
            depth: z.number().describe("1 for a pull request that is no child, 2 for its child"),
            parent: z.number().optional().describe("The number of the parent (absent at depth 1)"),
          }),
        )
        .describe("Each open pull request, a parent before its children"),
      deepest: z.number().describe("The largest depth, or 0 with no open pull request"),
    }),
    READS,
    ghPrStacks,
  ),
  gh(
    ["gh", "pr", "restack"],
    "Plan the steps that move the children of a pull request to its base. It gives the arguments of gh and git, and it runs none of them",
    z.object({ ...common, pr: pullText }),
    z.object({
      parent: z
        .object({
          pr: z.number().describe("The number of the parent"),
          state: z.string().describe("OPEN, MERGED or CLOSED"),
          branch: z.string().describe("The head branch of the parent"),
          base: z.string().describe("The base branch of the parent"),
          head: z.string().describe("The head commit of the parent. The rebase of a child starts there"),
        })
        .describe("The parent"),
      steps: z
        .array(
          z.object({
            pr: z.number().describe("The number of the child"),
            branch: z.string().describe("The head branch of the child"),
            move: argv.describe("The arguments of gh that change the base of the child"),
            rebase: argv.nullable().describe("The arguments of git for the rebase (null when the parent did not merge)"),
            push: argv.nullable().describe("The arguments of git for the push after the rebase (null when the parent did not merge)"),
          }),
        )
        .describe("One step for each open child"),
    }),
    READS,
    ghPrRestack,
    ["pr"],
  ),
  gh(
    ["gh", "pr", "hot-spots"],
    "The files that the most merged pull requests changed in a window. Such a file causes the most merge conflicts",
    z.object({
      ...common,
      since: z.iso.date("a day that exists, as YYYY-MM-DD").optional().describe("The first day of the window (default: 7 days before now)"),
      base: z.string().optional().describe("Only the pull requests into this branch"),
      top: z.number().int().min(1).max(1000).optional().describe("The most rows (default 20)"),
      limit: z.number().int().min(0).optional().describe("The count above which a file is a hot spot (default 15)"),
    }),
    z.object({
      since: z.string().describe("The first day of the window"),
      pulls: z.number().describe("The count of the merged pull requests of the window"),
      rows: z
        .array(
          z.object({
            file: z.string().describe("The path of the file"),
            prs: z.number().describe("The count of the pull requests that changed the file"),
            over: z.boolean().describe("True when the count is more than the limit"),
          }),
        )
        .describe("The files, the most pull requests first"),
      cut: z.array(z.number()).describe("The pull requests with 100 files or more: gh gives only the first 100"),
    }),
    READS,
    ghPrHotSpots,
  ),
  gh(
    ["gh", "pr", "create"],
    "Open a pull request",
    z.object({
      ...common,
      title: z.string().min(1).describe("The title"),
      body: z.string().describe("The text of the pull request"),
      base: z.string().optional().describe("The branch to merge into (default: the default branch)"),
      head: z.string().optional().describe("The branch with the changes (default: the current branch)"),
      draft: z.boolean().optional().describe("Open it as a draft"),
    }),
    created,
    MAKES,
    ghPrCreate,
  ),
  gh(
    ["gh", "pr", "mergeable"],
    "The mergeable state of a pull request. GitHub computes it in the background, so the procedure reads again until it has an answer",
    z.object({ ...late, pr: z.number().int().min(1).describe("The number of the pull request") }),
    z.object({
      pr: z.number().describe("The number of the pull request"),
      state: z.enum(["mergeable", "conflict", "closed", "not-yet", "incident", "unknown"]).describe(`The state. ${LATE_STATES}`),
      head: z.string().nullable().describe("The head commit at the read that gave the state"),
      testMerge: z.string().nullable().describe("The test merge commit of GitHub"),
      ...lateOutput,
    }),
    READS,
    ghPrMergeable,
    ["pr"],
  ),
  gh(
    ["gh", "pr", "behind"],
    "Tell if a green pull request that is behind its base branch can merge with no new build. It merges nothing, and it does not read the checks of the head",
    z.object({
      ...common,
      pr: z.number().int().min(1).describe("The number of the pull request"),
      maxBaseAgeHours: z.number().positive().optional().describe("The most hours from the commit of the merge base to the read (default 24)"),
      reads: z.number().int().min(1).max(60).optional().describe("The most reads of the mergeable state (default 5)"),
      waitMs: z.number().int().min(0).max(600_000).optional().describe("The wait between two reads of the mergeable state, in milliseconds (default 10000)"),
    }),
    z.object({
      pr: z.number().describe("The number of the pull request"),
      head: z.string().describe("The head commit"),
      base: z.string().describe("The base branch"),
      ahead: z.number().nullable().describe("The commits of the head that are not in the base branch"),
      behind: z.number().describe("The commits of the base branch that are not in the head"),
      baseAgeHours: z.number().nullable().describe("The hours from the commit of the merge base to the read"),
      verdict: z
        .object({
          merge: z.boolean().describe("True when the merge needs no new build"),
          code: z.enum(BEHIND_MERGE_CODES).describe("The code of the decision"),
          reason: z.string().describe("The reason"),
          files: z.array(z.string()).describe("At most 5 files of the commits behind that stop the merge"),
        })
        .optional()
        .describe("The decision (absent for a branch that is not behind)"),
    }),
    READS,
    ghPrBehind,
    ["pr"],
  ),
  gh(
    ["gh", "commit", "pulls"],
    "The pull requests of a commit. GitHub lists them some seconds after a push, so the procedure reads again until it has one",
    z.object({ ...late, sha: z.string().regex(COMMIT_PATTERN, "the SHA of a commit").describe("The SHA of the commit") }),
    z.object({
      sha: z.string().describe("The SHA of the commit"),
      state: z.enum(["found", "not-yet", "incident", "unknown"]).describe(`found: the commit has a pull request. ${LATE_STATES}`),
      pulls: z
        .array(
          z.object({
            number: z.number().describe("The number of the pull request"),
            state: z.string().nullable().describe("open or closed. A merged pull request is closed"),
            mergedAt: z.string().nullable().describe("The time of the merge"),
            base: z.string().nullable().describe("The branch that the pull request merges into"),
            url: z.string().nullable().describe("The page of the pull request"),
          }),
        )
        .describe("The pull requests of the commit"),
      ...lateOutput,
    }),
    READS,
    ghCommitPulls,
    ["sha"],
  ),
  gh(
    ["gh", "commit", "checks"],
    "The check runs of a commit. A new head has no check for some seconds, so the procedure reads again until it has one",
    z.object({ ...late, sha: z.string().regex(COMMIT_PATTERN, "the SHA of a commit").describe("The SHA of the commit") }),
    z.object({
      sha: z.string().describe("The SHA of the commit"),
      state: z.enum(["found", "not-yet", "incident", "unknown"]).describe(`found: the commit has a check. ${LATE_STATES}`),
      checks: z
        .array(
          z.object({
            name: z.string().describe("The name of the check"),
            status: z.string().describe("queued, in_progress, completed or another state of GitHub"),
            conclusion: z.string().nullable().describe("The result of a completed check"),
            url: z.string().nullable().describe("The page of the check"),
          }),
        )
        .describe("The check runs of the commit, from all the pages"),
      ...lateOutput,
    }),
    READS,
    ghCommitChecks,
    ["sha"],
  ),
  gh(
    ["gh", "commit", "run"],
    "The newest workflow run of a commit for an event. GitHub starts a run some seconds after a push, so the procedure reads again until it has one",
    z.object({
      ...late,
      sha: z.string().regex(FULL_COMMIT_PATTERN, "the full SHA of a commit").describe("The full SHA of the commit"),
      workflow: workflowFile.optional(),
      event: z.string().regex(/^[a-z_]+$/, "an event of a workflow").optional().describe("The event of the run (default push)"),
    }),
    z.object({
      sha: z.string().describe("The SHA of the commit"),
      state: z.enum(["found", "not-yet", "incident", "unknown"]).describe(`found: the commit has a run. ${LATE_STATES}`),
      run: z
        .object({
          id: z.number().describe("The id of the run"),
          attempt: z.number().describe("The number of the attempt"),
          status: z.string().describe("queued, in_progress, completed or another state of GitHub"),
          conclusion: z.string().nullable().describe("The result of a completed run"),
          event: z.string().describe("The event that started the run"),
          path: z.string().nullable().describe("The file of the workflow"),
          createdAt: z.string().describe("The time when GitHub made the run"),
          url: z.string().nullable().describe("The page of the run"),
        })
        .nullable()
        .describe("The newest run"),
      ...lateOutput,
    }),
    READS,
    ghCommitRun,
    ["sha", "workflow"],
  ),
  statusIncidents,
  gh(
    ["gh", "commit", "rollup"],
    "The state of all the checks of a commit, also of more than 100 checks. A check counts with its newest run, so a cancelled run with a newer green run is not red",
    z.object({
      ...common,
      repo: common.repo.unwrap().describe("The repository as owner/name"),
      sha: z.string().regex(COMMIT_PATTERN, "the SHA of a commit").describe("The SHA of the commit"),
    }),
    z.object({
      sha: z.string().describe("The SHA of the commit"),
      state: z.string().describe("SUCCESS, FAILURE, ERROR, PENDING, EXPECTED, or NONE for a commit with no check"),
      github: z.string().nullable().describe("The state of GitHub, which counts each replaced run"),
      failed: z.array(z.string()).describe("The names of the red checks"),
      total: z.number().describe("The count of the checks"),
    }),
    READS,
    ghCommitRollup,
    ["repo", "sha"],
  ),
  gh(
    ["gh", "account", "login"],
    "The login of the user of the token of gh",
    z.object(account),
    z.object({ login: z.string().describe("The login") }),
    READS,
    ghAccountLogin,
  ),
  gh(
    ["gh", "account", "repos"],
    "All the repositories of the user of the token, of an organization or of a user. A list that is not whole is an error",
    z.object({
      ...account,
      organization: login.describe("The login of an organization"),
      user: login.describe("The login of a user. GitHub gives only the public repositories"),
      visibility: z.enum(["all", "public", "private"]).optional().describe("The repositories to give (default all)"),
      mostPages: z.number().int().min(1).max(1000).optional().describe("The most pages of 100 repositories (default 30)"),
    }),
    z.object({
      repositories: z
        .array(
          z.object({
            name: z.string().describe("The name without the owner"),
            fullName: z.string().describe("The name with the owner"),
            private: z.boolean().describe("True for a repository that is not public"),
            archived: z.boolean().describe("True for an archived repository"),
            disabled: z.boolean().describe("True for a repository that GitHub disabled"),
          }),
        )
        .describe("The repositories, in the order of GitHub"),
      total: z.number().describe("The count of the repositories"),
    }),
    READS,
    ghAccountRepos,
  ),
  gh(
    ["gh", "run", "list"],
    "The workflow runs of a repository",
    z.object({
      ...common,
      workflow: z.string().optional().describe("The name or the file of a workflow"),
      branch: z.string().optional().describe("Only the runs of this branch"),
      status: z.string().optional().describe("Only the runs with this status, for example completed or failure"),
      limit: z.number().int().min(1).max(1000).optional().describe("The most runs (default 20)"),
    }),
    z.object({ items: z.array(runItem).describe("The runs, the newest first"), cut }),
    READS,
    ghRunList,
  ),
  gh(["gh", "run", "view"], "One workflow run with its jobs", z.object({ ...common, run: z.number().int().min(1).describe("The id of the run") }), z.object({ item: runItem.describe("The run") }), READS, ghRunView, ["run"]),
  gh(
    ["gh", "run", "rerun"],
    "Run a workflow run again",
    z.object({ ...common, run: z.number().int().min(1).describe("The id of the run"), failedOnly: z.boolean().optional().describe("Only the jobs that failed") }),
    z.object({ run: z.number().describe("The id of the run") }),
    MAKES,
    ghRunRerun,
    ["run"],
  ),
  gh(["gh", "release", "list"], "The releases of a repository", z.object({ ...common, limit }), cutList, READS, ghReleaseList),
  gh(["gh", "release", "view"], "One release: the release of a tag, or the latest release", z.object({ ...common, tag: z.string().optional().describe("The tag (default: the latest release)") }), item, READS, ghReleaseView, ["tag"]),
  gh(
    ["gh", "issue", "list"],
    "The issues of a repository",
    z.object({
      ...common,
      state: z.enum(["open", "closed", "all"]).optional().describe("The state (default open)"),
      label: z.string().optional().describe("Only the issues with this label"),
      author: z.string().optional().describe("Only the issues of this author"),
      search: z.string().optional().describe("A search of GitHub"),
      limit,
    }),
    cutList,
    READS,
    ghIssueList,
  ),
  gh(["gh", "issue", "view"], "One issue, with its comments", z.object({ ...common, issue: z.string().min(1).describe("The number or the URL of the issue") }), item, READS, ghIssueView, ["issue"]),
  gh(
    ["gh", "issue", "create"],
    "Open an issue",
    z.object({ ...common, title: z.string().min(1).describe("The title"), body: z.string().describe("The text of the issue"), labels: z.array(z.string()).optional().describe("The labels") }),
    created,
    MAKES,
    ghIssueCreate,
  ),
  gh(
    ["gh", "issue", "comment"],
    "Add a comment to an issue or a pull request",
    z.object({ ...common, issue: z.string().min(1).describe("The number or the URL of the issue or the pull request"), body: z.string().min(1).describe("The text of the comment") }),
    created,
    MAKES,
    ghIssueComment,
    ["issue"],
  ),
  gh(
    ["gh", "workflow", "run"],
    "Start a workflow run (a workflow_dispatch event) on a branch or a tag, with the inputs of the workflow",
    z.object({
      ...common,
      workflow: z.string().min(1).describe("The name, the file name or the id of the workflow"),
      ref: z.string().min(1).optional().describe("The branch or the tag (default: the default branch)"),
      inputs: z.record(z.string(), z.string()).optional().describe("The inputs of the workflow, each one as -f key=value"),
    }),
    z.object({
      workflow: z.string().describe("The workflow"),
      ref: z.string().optional().describe("The branch or the tag"),
      url: z.string().optional().describe("The URL of the new run, when gh prints it"),
      run: z.number().optional().describe("The id of the new run, when gh prints its URL"),
    }),
    MAKES,
    ghWorkflowRun,
    ["workflow"],
  ),
  gh(
    ["gh", "run", "download"],
    "Download the artifacts of a workflow run into a folder",
    z.object({
      ...common,
      run: z.number().int().min(1).describe("The id of the run"),
      names: z.array(z.string().min(1)).optional().describe("Only the artifacts with these names"),
      patterns: z.array(z.string().min(1)).optional().describe("Only the artifacts with names that match these glob patterns"),
      dir: z.string().min(1).optional().describe("The folder for the artifacts (default: the folder where gh runs)"),
    }),
    z.object({ run: z.number().describe("The id of the run"), dir: z.string().describe("The folder of the artifacts") }),
    DOWNLOADS,
    ghRunDownload,
    ["run"],
    DOWNLOAD_IN_A_ROOT,
  ),
  gh(
    ["gh", "run", "log"],
    "The steps and the output lines of one job of a workflow run, without the echo of each script",
    z.object({
      ...common,
      job: z.number().int().min(1).describe("The id of the job (gh.run.view gives it in jobs)"),
      contains: z.string().min(1).optional().describe("Only the lines that contain this text"),
      limit: z.number().int().min(1).max(10_000).optional().describe("The most lines, from the end of the log (default 200)"),
    }),
    z.object({
      job: z.number().describe("The id of the job"),
      steps: z.array(z.object({ title: z.string().describe("The first line of the script, or the action"), seconds: z.number().nullable().describe("The time from the first line to the last line") })).describe("The steps, in the order of the log"),
      errors: z
        .array(
          z.object({
            at: z.string().nullable().describe("The time stamp of GitHub"),
            text: z.string().describe("The error line, with no mark of GitHub"),
            step: z.number().describe("The place of its step in steps"),
            marked: z.boolean().describe("True for a line with the mark ##[error] of GitHub"),
          }),
        )
        .describe("The error lines of the log (at most 20), one time each, in the order of the log. The lines with the mark of GitHub come first in the choice"),
      errorTotal: z.number().describe("The count of the error lines before the limit of 20"),
      lines: z
        .array(z.object({ at: z.string().nullable().describe("The time stamp of GitHub"), text: z.string().describe("The line, with no time stamp and no color code"), step: z.number().describe("The place of its step in steps") }))
        .describe("The output lines"),
      total: z.number().describe("The count of the matching lines before the limit"),
    }),
    READS,
    ghRunLog,
    ["job"],
  ),
  gh(
    ["gh", "run", "waiting"],
    "The runs of a workflow that wait. The run of a new merge can cancel such a run, so a program holds the merge until the list is empty",
    z.object({
      ...common,
      repo: common.repo.unwrap().describe("The repository as owner/name"),
      workflow: z.string().min(1).optional().describe("The name or the file of the workflow (default release.yml)"),
    }),
    z.object({
      workflow: z.string().describe("The workflow"),
      exists: z.boolean().describe("False when the default branch does not have the workflow"),
      waiting: z
        .array(z.object({ run: z.number().describe("The id of the run"), status: z.string().describe("queued, pending, waiting or requested") }))
        .describe("The waiting runs among the newest 5 runs"),
      hold: z.string().optional().describe("The reason to hold a merge (absent when no run waits)"),
    }),
    READS,
    ghRunWaiting,
    ["repo"],
  ),
  gh(
    ["gh", "run", "tests"],
    "The time of each test file of a workflow run, from the logs of its completed jobs. It reads the file lines of vitest",
    z.object({
      ...common,
      run: z.number().int().min(1).describe("The id of the run"),
      name: z.string().min(1).optional().describe("Only the jobs with this text in their name. One call reads at most 30 jobs"),
    }),
    z.object({
      run: z.number().describe("The id of the run"),
      jobs: z
        .array(
          z.object({
            job: z.number().describe("The id of the job"),
            name: z.string().describe("The name of the job"),
            conclusion: z.string().nullable().describe("The conclusion of the job"),
            read: z.boolean().describe("False when GitHub has no log of the job"),
            files: z.number().describe("The count of the test files in the log"),
            seconds: z.number().describe("The sum of the times of the test files"),
          }),
        )
        .describe("The completed jobs"),
      files: z
        .array(
          z.object({
            file: z.string().describe("The path of the file as the log has it"),
            seconds: z.number().describe("The time of the file"),
            tests: z.number().nullable().describe("The count of the tests"),
            failed: z.boolean().describe("True when the file has a failure. Its time can be the time limit of a test"),
            job: z.number().describe("The id of the job that ran the file"),
          }),
        )
        .describe("The test files of each job"),
    }),
    READS,
    ghRunTests,
    ["run"],
  ),
  gh(
    ["gh", "run", "skips"],
    "The green runs of a workflow with a skipped job. A condition that is always false hides behind such a run",
    z.object({
      ...common,
      workflow: z.string().min(1).describe("The workflow: its file name, its name or its id"),
      branch: z.string().optional().describe("Only the runs of this branch"),
      limit: z.number().int().min(1).max(100).optional().describe("The most green runs (default 20). Each run costs one request"),
    }),
    z.object({
      runs: z.number().describe("The count of the green runs that the call read"),
      skips: z
        .array(
          z.object({
            run: z.number().describe("The id of the run"),
            createdAt: z.string().describe("The time of the run, in ISO 8601"),
            event: z.string().describe("The event that started the run"),
            skipped: z.array(z.string()).describe("The names of the skipped jobs, without the gate summary jobs"),
            noneRan: z.boolean().describe("True when each job of the run was skipped, without the gate summary jobs"),
          }),
        )
        .describe("The green runs with a skipped job, the newest run first"),
      streak: z.number().describe("The most of these runs in a row"),
    }),
    READS,
    ghRunSkips,
    ["workflow"],
  ),
  gh(
    ["gh", "run", "head-minutes"],
    "The job minutes of the pull request runs of a workflow: cancelled runs, green runs on a head that a later push replaced, and runs on the last head",
    z.object({
      ...common,
      repo: z.string().regex(REPO_PATTERN, "owner/name").describe("The repository as owner/name"),
      workflow: z.string().min(1).describe("The name of the workflow, as its field name has it"),
      from: z.iso.datetime({ offset: true }).describe("The start of the window, in ISO 8601"),
      to: z.iso.datetime({ offset: true }).describe("The end of the window, in ISO 8601"),
    }),
    z.object({
      fates: z.object({ cancelled: fateCount, replaced: fateCount, last: fateCount, failed: fateCount, open: fateCount, skipped: fateCount, other: fateCount }).describe("The runs and the minutes of each fate. An open run has no end yet, and a skipped run did no work"),
      neverDraft: fateCount.describe("The part of replaced on pull requests that were not a draft at any time"),
      pulls: z.number().describe("The pull requests that were open in the window"),
      drafted: z.number().describe("The pull requests that were a draft at some time"),
      lostHeads: z.number().describe("The heads that the read does not have. Above 0, the minutes are the least value"),
    }),
    READS,
    ghRunHeadMinutes,
    ["repo", "workflow"],
  ),
  gh(
    ["gh", "workflow", "group"],
    "Tell which runs a dispatch of a workflow cancels or waits for, from its concurrency group. It starts no run",
    z.object({
      ...common,
      workflow: workflowFile,
      ref: z.string().regex(/^[\w][\w./-]*$/, "a branch or a tag").optional().describe("The branch or the tag of the dispatch (default: the default branch)"),
      inputs: z.array(z.string()).optional().describe("The inputs of the dispatch, as name=value"),
    }),
    z.object({
      ref: z.string().describe("The branch or the tag"),
      group: z.string().optional().describe("The group as text (absent when the workflow has none)"),
      jobGroups: z.array(z.string()).describe("The jobs with a group of their own. The verdict does not read these groups"),
      verdict: z.enum(["free", "waits", "cancels", "unknown"]).describe("free: no run is affected. waits: the new run waits. cancels: it cancels runs. unknown: the group depends on a value that the API does not give"),
      reason: z.string().optional().describe("The reason of the verdict"),
      cancels: z.array(groupRun).describe("The runs that a dispatch cancels"),
      behind: z.array(groupRun).describe("The runs that a dispatch waits for"),
      unsure: z.array(groupRun).describe("The active runs that the reader cannot place"),
      waitFirst: groupRun.optional().describe("The run to wait for before a dispatch with inputs. A newer run replaces a waiting run, and its inputs are lost"),
      sharedWith: z.array(z.string()).describe("The other workflow files with the same text of the group. A run of them also holds the group, and the call does not read their runs"),
      complete: z.boolean().describe("False when a status has more active runs than the call reads, or when sharedWith names a file"),
    }),
    READS,
    ghWorkflowGroup,
    ["workflow"],
  ),
  gh(
    ["gh", "workflow", "schedule"],
    "The cron lines of a workflow, the periods that GitHub dropped, and the problem of its newest scheduled runs. It starts no run",
    z.object({
      ...common,
      workflow: workflowFile,
      days: z.number().int().min(1).max(90).optional().describe("The days of the window (default 7)"),
    }),
    z.object({
      name: z.string().describe("The name of the workflow"),
      path: z.string().describe("The path of the file"),
      url: z.string().describe("The page of the workflow"),
      state: z.string().describe("The state: active, or for example disabled_inactivity"),
      crons: z.array(z.string()).describe("The cron lines of now. An empty list means no schedule. A line with a time zone starts with CRON_TZ="),
      since: z.string().optional().describe("The time of the commit that last changed the cron lines"),
      periodMs: z.number().optional().describe("The largest gap between two times of the cron lines, in milliseconds"),
      next: z.string().optional().describe("The next time of the cron lines"),
      record: z
        .object({
          slots: z.number().describe("The periods whose grace passed"),
          scheduled: z.number().describe("The periods with a scheduled run"),
          dropped: z.number().describe("The periods with no scheduled run"),
          filled: z.number().describe("The dropped periods that a green run of a different event filled"),
          unserved: z.number().describe("The dropped periods with no green run"),
          rate: z.number().optional().describe("dropped / slots (absent with no period)"),
          newestDrop: z.string().optional().describe("The start of the newest dropped period"),
        })
        .optional()
        .describe("The periods of the window, from the last change of the cron lines"),
      greensCut: z.boolean().optional().describe("True when the window has more green runs than the call reads. The count filled can then be too low"),
      problem: z
        .object({
          kind: z.enum(["red", "red-streak", "missing", "schedule-off", "never"]).describe("The kind of the problem"),
          text: z.string().describe("The problem in words"),
          url: z.string().describe("The page to open"),
        })
        .optional()
        .describe("The problem (absent when there is none)"),
    }),
    READS,
    ghWorkflowSchedule,
    ["workflow"],
  ),
  gh(
    ["gh", "run", "merged"],
    "The open runs that test a commit of a merged pull request, also the runs of the pull requests that it joined. It stops no run",
    z.object({ ...common, pr: z.number().int().min(1).describe("The number of the merged pull request") }),
    z.object({
      pr: z.number().describe("The number of the pull request"),
      runs: z
        .array(
          z.object({
            run: z.number().describe("The id of the run"),
            workflow: z.string().describe("The name of the workflow"),
            branch: z.string().describe("The branch of the run"),
            event: z.string().describe("The event that started the run"),
            status: z.string().describe("queued, pending, waiting, requested or in_progress"),
            url: z.string().describe("The page of the run"),
          }),
        )
        .describe("The open runs, without the runs on the base branch"),
      unread: z.number().describe("The count of the commits that the call did not compare. With 0, the list is complete"),
    }),
    READS,
    ghRunMerged,
    ["pr"],
  ),
  gh(
    ["gh", "api"],
    "Call the GitHub API and give the parsed JSON. A method other than GET can change or delete data",
    z.object({
      ...common,
      endpoint: z.string().min(1).describe("The endpoint, for example repos/{owner}/{repo}/pulls or graphql"),
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).optional().describe("The HTTP method (default GET)"),
      fields: z
        .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
        .optional()
        .describe("The parameters: a string goes as -f, another value as -F. GET sends them in the query. Give a number with a fraction in body"),
      body: z.unknown().optional().describe("A JSON body, sent with --input from a temporary file"),
      paginate: z.boolean().optional().describe("Get all the pages. The pages of an array become one array"),
      tries: z.number().int().min(1).max(10).optional().describe("The most tries of a read (default 1). It starts again after a 5xx status, a time limit or no link. A write gets one try"),
    }),
    z.object({ data: z.unknown().describe("The parsed JSON of the response (null when it is empty)") }),
    CALLS_API,
    ghApi,
    ["endpoint"],
  ),
];

const ghPackage: PackageDefinition = definePackage("@procedures/gh", procedures, [shellModule]);

export const ghModule: ProcedureModule = ghPackage.module;

export default ghModule;

/**
 * This function registers the procedures of @procedures/gh in a registry. The default is the
 * global registry.
 */
export const registerGhProcedures: PackageDefinition["register"] = ghPackage.register;
