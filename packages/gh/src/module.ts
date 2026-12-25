/**
 * The procedures of @procedures/gh as data. Importing this file registers nothing.
 *
 * Each procedure but three runs the GitHub CLI (`gh`) through `shell.run`, with an argument list and
 * no shell (roadmap R42). `gh.pr.ref`, `gh.call.parse` and `gh.fault.kind` are pure functions of their input. The reads declare `reads: ["network"]`. The procedures that make or change
 * something on GitHub declare `writes: ["network"]`. `gh.run.download` writes files, so it
 * declares `writes: ["fs"]`.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/gh
 */

import * as z from "zod";
import { definePackage, pathToKey, type AnyProcedure, type Effects, type FsRootRules, type ProcedureModule, createProcedure, type PackageDefinition } from "@procedures/client";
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
import { PULL_COMMITS_MAX } from "./states.js";
import { ghPrCreate } from "./procedures/gh/pr/create.js";
import { ghPrMergeable } from "./procedures/gh/pr/mergeable.js";
import { ghCommitPulls } from "./procedures/gh/commit/pulls.js";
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
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, "owner/name").optional().describe("The repository as owner/name (default: the repository of the folder)"),
  cwd: z.string().optional().describe("The folder where gh runs"),
  timeoutMs: z.number().int().min(1).optional().describe("The time limit of the command, in milliseconds"),
};
/** The input of a read that GitHub answers late: the most reads and the wait between them. */
const late = {
  ...common,
  reads: z.number().int().min(1).max(60).optional().describe("The most reads (default 5)"),
  waitMs: z.number().int().min(0).max(600_000).optional().describe("The wait between two reads, in milliseconds (default 10000)"),
};
const reads = z.number().describe("The reads that the procedure made");
const limit = z.number().int().min(1).max(1000).optional().describe("The most items (default 30)");
const list = z.object({ items: z.array(z.record(z.string(), z.unknown())).describe("The JSON objects that gh gives") });
const item = z.object({ item: z.record(z.string(), z.unknown()).describe("The JSON object that gh gives") });
const created = z.object({ url: z.string().describe("The URL of what gh made") });

/** One procedure of this package. Each one runs gh through shell.run, and declares it. */
function gh<I, O>(
  path: string[],
  description: string,
  input: z.ZodType<I>,
  output: z.ZodType<O>,
  effects: Effects,
  handler: (input: I, ctx: Parameters<typeof ghPrList>[1]) => Promise<O>,
  args: string[] = [],
): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(input)
    .output(output)
    .meta({ description, args, shorts: {}, output: "json", effects, calls: ["shell.run"], fsRoot: pathToKey(path) === "gh.run.download" ? DOWNLOAD_IN_A_ROOT : IN_A_ROOT })
    .handler(handler as never)
    .build() as unknown as AnyProcedure;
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
  .handler(ghPrRef as never)
  .build() as unknown as AnyProcedure;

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
  .handler(ghFaultKind as never)
  .build() as unknown as AnyProcedure;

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
  .handler(ghCallParse as never)
  .build() as unknown as AnyProcedure;

const pullText = z.string().min(1).describe("The number, the branch or the URL of the pull request");
const argv = z.array(z.string());

const procedures: AnyProcedure[] = [
  prRef,
  faultKind,
  callParse,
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
    list,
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
      since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().describe("The first day of the window (default: 7 days before now)"),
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
      state: z.enum(["mergeable", "conflict", "closed", "unknown"]).describe("The state. unknown: GitHub gave no answer in the reads, and it is not a conflict"),
      head: z.string().nullable().describe("The head commit at the read that gave the state"),
      testMerge: z.string().nullable().describe("The test merge commit of GitHub"),
      reads,
    }),
    READS,
    ghPrMergeable,
    ["pr"],
  ),
  gh(
    ["gh", "commit", "pulls"],
    "The pull requests of a commit. GitHub lists them some seconds after a push, so the procedure reads again until it has one",
    z.object({ ...late, sha: z.string().regex(/^[0-9a-f]{7,64}$/i, "the SHA of a commit").describe("The SHA of the commit") }),
    z.object({
      sha: z.string().describe("The SHA of the commit"),
      state: z.enum(["found", "unknown"]).describe("unknown: GitHub listed no pull request in the reads"),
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
      reads,
    }),
    READS,
    ghCommitPulls,
    ["sha"],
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
    list,
    READS,
    ghRunList,
  ),
  gh(["gh", "run", "view"], "One workflow run with its jobs", z.object({ ...common, run: z.number().int().min(1).describe("The id of the run") }), item, READS, ghRunView, ["run"]),
  gh(
    ["gh", "run", "rerun"],
    "Run a workflow run again",
    z.object({ ...common, run: z.number().int().min(1).describe("The id of the run"), failedOnly: z.boolean().optional().describe("Only the jobs that failed") }),
    z.object({ run: z.number().describe("The id of the run") }),
    MAKES,
    ghRunRerun,
    ["run"],
  ),
  gh(["gh", "release", "list"], "The releases of a repository", z.object({ ...common, limit }), list, READS, ghReleaseList),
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
    list,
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
            noneRan: z.boolean().describe("True when no job of the run ended with success, without the gate summary jobs"),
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
        .describe("The parameters: a string goes as -f, another value as -F. GET sends them in the query"),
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
