# @procedures/gh

## 0.78.4

### Patch Changes

- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/http@0.77.4
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0

## 0.78.3

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.78.2

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.78.1

### Patch Changes

- 0403197: The error of a failed `gh` command has the field `end`, which tells how the command ended, for example `end.timedOut`. The retry of a read uses this field. Before, it compared the duration with the time limit.
- 965ab80: A read of the GitHub API survives a wrong first lookup of its name.
  
  - `@procedures/http`: the host policy has the new option `loopbackNames`. With `false`, a public name of `allow` does not keep a loopback address. The check looks the name up again, as it does for each other public name. The default is `true`, as before.
  - `@procedures/gh`: `githubGet` uses this option, and it sends its GET through the procedure `http.request`. Thus the GET has a span, and each new lookup is an event of that span. A second parameter gives more hosts, a resolver, a clock and a random part.
  
  PATCH: new optional parameters, before 1.0.0.
- Updated dependencies
- Updated dependencies [965ab80]
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/http@0.77.2
  - @procedures/shell@0.78.0

## 0.78.0

### Minor Changes

- fd1ca96: One reader of a job log, one reader of a list with many pages, and one late read of a fact that GitHub gives after the event.
  
  The reader of a job log takes the log as a stream, and it finds the error lines:
  
  - `readJobLog(chunks, rule)` of `@procedures/gh/job-log` reads a log that comes in chunks of text or bytes. It gives the groups, the steps with their time stamps, and the error lines. A cut at any place gives the same result, and the function keeps no line. When the stream breaks, it throws the error of the stream.
  - `jobLogErrors(lines, rule)` gives the error lines of a log, each one time, with its step. The echo of a script is not an error line. `JOB_LOG_ERROR_RULE` is the usual rule.
  - `jobLogLineReader()` gives the lines of a stream.
  - `gh.run.log` has the new outputs `errors` and `errorTotal`: at most 20 error lines, the lines with the mark of GitHub first in the choice, and the count of all of them. Its span has the count of the lines, the steps and the error lines.
  
  The readers of lists have one loop over the pages, also for the checks of a commit:
  
  - The new entry point `@procedures/gh/rollup` has `readRollupState(send, ref, options)` and `readRollup`. They read all the pages of the checks. Before, `effectiveRollupState` got one page of 100 checks, and a longer list with a replaced red run stayed red.
  - `rollupPageRequest` and `extractRollupPage` are the request and the answer of one page. `ROLLUP_SELECTION` now also selects `pageInfo`.
  - `restPageRequest`, `extractRestPage` and `extractAccountRepositories` do the same for a list of the REST API. `readPages` is the loop. It counts each list in the metric `gh.list.reads`.
  - The new procedures are `gh.commit.rollup`, `gh.account.login` and `gh.account.repos`. A list that is not whole is an error.
  - `urlTemplate` puts `{org}` and `{username}` in the paths of `/orgs` and `/users`, so a metric names no account.
  
  The late reads tell why GitHub gave no answer:
  
  - **Breaking for a check of each state:** `MergeableState`, the state of `CommitPullsRead`, `gh.pr.mergeable` and `gh.commit.pulls` have the new values `not-yet` and `incident`. A caller gets them only with the new options `limitMs` and `incident` (the input `incidents` of a procedure).
  - `lateRead` gives its `state`, and `at`: the time of each read. `limitMs` is a time limit, and `ageMs` is the time from the event for a caller that reads one time in each round.
  - The new entry points `@procedures/gh/late-reads` and `@procedures/gh/incidents` have the functions with no procedure. The late procedures have the inputs `limitMs`, `ageMs` and `incidents`.
  - `urlTemplate` puts `{sha}` in place of a short SHA after `commits`, so a metric names no commit.
  - `readHeadChecks` and `readPushRun` are late reads of the checks and of the run of a commit. Their procedures are `gh.commit.checks` and `gh.commit.run`.
  - `readIncidents`, `openIncident`, `incidentAt` and `incidentLookup` read the incidents of GitHub from its status page. The procedure is `gh.status.incidents`.
  - The metrics are `gh.late.duration` and `gh.incidents.reads`.

### Patch Changes

- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [68695ef]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1
  - @procedures/http@0.77.1

## 0.77.0

### Patch Changes

- 753989e: The `flush` of `fileEtagStore` prunes the folder only after a write. A process that only reads answers does not read the state of each file at its end. In a folder of 8,000 answers, that read was most of the time of a short command.
- 06c78a4: `outsideCalls` of `@procedures/gh/calls` gets the option `judge`. It gives a failed call the error type, more attributes and the status message of the caller. With no `judge`, each span and each record is the same as before.
- 06c78a4: Each commit of `readPullCommits` and `gh.pr.commits` gets `headline`, the first line of its message. The field is absent when the answer of GitHub has none.
- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/http@0.77.0
  - @procedures/json@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/shell@0.76.6
  - @procedures/http@0.76.6
  - @procedures/json@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- 539495b: Add six entries: `/dispatch-group`, `/workflow-rules`, `/run-change`, `/head-minutes`, `/scheduled-runs` and `/cron-history`. Add the procedures `gh.workflow.group`, `gh.workflow.schedule`, `gh.workflow.faults`, `gh.run.change` and `gh.run.head-minutes`, and `isRepoRef` on `/states`.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/fs@0.76.5
  - @procedures/http@0.76.5
  - @procedures/json@0.76.5
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 4bf7336: A failed read of GitHub tells if GitHub is away, and the procedure `gh.fault.kind` gives the kind of a failure text.
  
  - `READ_FAULT_KINDS` has the new kind `no-link`: the connection to GitHub failed.
  - A fault has the new optional field `away`: true when a later read can pass with no change of the caller.
  - The words `returned error: 5xx` of git and an answer that is cut have their kinds.
  - `ReadFaultError.of` makes the error from the output of a failed command.
- 694fe81: Six new procedures read the state of pull requests and runs. `gh.pr.verdict` gives the result of the checks as one word. `gh.pr.stacks` gives the stacks of the open pull requests, and `gh.pr.restack` plans the steps for the children of a parent. `gh.pr.hot-spots` ranks the files that many pull requests change. `gh.run.skips` finds the green runs that skipped a job. `gh.call.parse` reads the words of a `gh api` command.
  
  Their rules are pure functions in the new entries `/checks`, `/stack`, `/green-skips`, `/hot-spots` and `/api-words`. The entry `/run-reads` reads workflow runs through REST in the form of `gh --json`. The entry `/rate-hold` holds the reads of a process after a refusal for the rate. The entry `/states` has `pullFieldsQuery` and `isPullRef`.
- 4bf7336: `gh.run.log` and `gh.run.tests` read a job log also with `gh` 2.107. That version refuses to print the color codes of a log.
  
  - When `gh` asks for the option `--allow-escape-sequences`, the procedures read the log again with it.
  - The new entry `@procedures/gh/log-read` gives this read to a program that starts `gh` itself: `ghLogText`, `ghLogReader` and `ghLogAnswer`.
- 4bf7336: A read of GitHub can start again after a fault of GitHub or of the link to it.
  
  - The new entry `@procedures/gh/retry` has `retryRead`. It starts a read again after a time limit, a 5xx status, no link or a cut answer.
  - A 4xx status ends the read at once. A write gets one try, because GitHub can have done it before the fault.
  - `gh.api` has the new option `tries`. The default is one try, as before.
  - Each read has one span with the count of its tries. The metrics are `gh.read.tries` and `gh.read.duration`.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/http@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/http@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/shell@0.76.2
  - @procedures/http@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/shell@0.76.1
  - @procedures/http@0.76.1

## 0.76.0

### Minor Changes

- 75d75e7: Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.
  
  `@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.
  
  A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.
  
  To move a host:
  
  1. Set `@mark1russell7/service` to `^0.15.1` in the host.
  2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
  3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.
  
  New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- e91e142: Two new procedures. `gh.run.tests` gives the time of each test file of a workflow run, from the logs of its jobs, so a tool can split the files over the jobs by time. `gh.run.merged` lists the open runs that test a commit of a merged pull request. The new entry `@procedures/gh/test-log` has the reader of the file lines as pure functions.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/shell@0.76.0
  - @procedures/http@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/shell@0.75.1
  - @procedures/client@0.75.1
  - @procedures/http@0.75.1

## 0.75.0

### Patch Changes

- a631fca: A meter for the GraphQL calls of GitHub, in the new entry `@procedures/gh/graphql-meter`. `createGraphqlMeter` gives a transport for `createRestClient`. It counts each `POST /graphql` for a caller name, with the records of the conditional GET client. Under the floor of the GraphQL budget, the next request throws `GraphqlFloorError` before its call. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0
  - @procedures/fs@0.75.0
  - @procedures/http@0.75.0

## 0.74.1

### Patch Changes

- 17acd86: Tools that commit to a checkout, push and merge pull requests get their functions from the packages.
  
  `@procedures/shell`: the new entry `./lock` has lock files with an owner record. A lock of a stopped owner goes away, and a wait has a time limit. The new procedure `shell.lock.read` tells if a lock is held.
  
  `@procedures/git`: the new procedures are `git.objects.read` (many objects with one start of git), `git.mergeFile` (a merge of three texts), `git.sharedTree.check` (is a git command safe in a checkout that others use?) and `git.merge.probe` (the merge test of a pull request in a bare cache). The new entries are `./objects`, `./work-files`, `./network`, `./shared-tree` and `./merge-probe`.
  
  `@procedures/gh`: the new procedure `gh.run.waiting` gives the runs of a workflow that a merge can cancel. The new entries are `./release-runs`, `./read-fault` and `./calls`.
  
  Waits, merges and calls have spans, metrics and log records with the API of OpenTelemetry. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/client@0.74.1
  - @procedures/fs@0.74.1
  - @procedures/http@0.74.1

## 0.74.0

### Patch Changes

- 20898a9: The new entry `@procedures/gh/job-log` reads the log of a job of GitHub Actions. It has pure functions only: `jobLogLines`, `jobLogGroups`, `jobLogSteps`, `outputLines`, `firstOutput`, `stampOf` and `logLineText`. The lines that GitHub prints as the echo of a script are not output, so a search does not find the text of a command that did not run. The new procedure `gh.run.log` gives the steps and the output lines of one job. A patch, as the rule for 0.x gives for a new feature.
- 20898a9: Reads that wait for the late answers of GitHub.
  
  - The new function `readMergeable` reads a pull request until GitHub gives its mergeable state. The result is `mergeable`, `conflict`, `closed` or `unknown`. A `null` after the last read is `unknown`, not a conflict.
  - The new function `readCommitPulls` reads the pull requests of a commit until GitHub lists one. An empty list after the last read is `unknown`.
  - The new function `lateRead` is the loop of both. It uses `retry` of `@mark1russell7/service` on the clock of the caller.
  - The new procedures `gh.pr.mergeable` and `gh.commit.pulls` make these reads through `gh api`.
  - `readBehindMerge` uses `readMergeable`. A closed pull request stops it at the first read. Its other decisions stay the same.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 20898a9: The commits of a pull request:
  
  - The new procedure `gh.pr.commits` gives the newest commits of a pull request, each with its count of parents, its committer time and its author.
  - The entry `@procedures/gh/states` gets `pullCommitsQuery` and `pullCommitsOf`, a pure query builder and its reader. One query reads up to 50 pull requests. `readPullCommits` does the two steps with the transport of the caller.
  - `newestCommit` gives the commit with the latest committer time. With `merges: false`, a merge commit does not count.
  
  A patch, as the rule for 0.x gives for a new feature.
- 6d09833: The new entry `./pull-ref` reads and writes the ref of a pull request as text. `parsePullRef` reads `12`, `#12`, `owner/name#12` and the URL forms, and it gives the repository in lower case. `formatPullRef` writes each form. `findPullRefs` gives each pull request that a longer text names.
  
  The new procedure `gh.pr.ref` gives the ref of a text and each of its forms. It runs no command and sends no request.
  
  A PATCH, as the rule for 0.x gives for a feature with no breaking change.
- 20898a9: The REST client of GitHub has list reads: `readRestPages` gives the items of all the pages of a list. `readViewerLogin` gives the login of the user of a token. `readAccountRepositories` gives the repositories of an account. A read gives `undefined` for a list that it cannot read to its end, and does not give a part of a list. The pure parts `viewerRequest`, `extractViewerLogin` and `accountRepositoriesList` are for a client of your own. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/shell@0.74.0
  - @procedures/fs@0.74.0
  - @procedures/http@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/shell@0.73.0
  - @procedures/http@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
  - @procedures/fs@0.72.0
  - @procedures/http@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/shell@0.71.5
  - @procedures/http@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/shell@0.71.4
  - @procedures/http@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/shell@0.71.3
  - @procedures/http@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/shell@0.71.2
  - @procedures/http@0.71.2

## 0.71.1

### Patch Changes

- e84cafe: The installation tokens of a GitHub App: `installationTokenRequest` (it needs at least one repository and one permission), `extractInstallationToken`, `createInstallationToken`, `repositoryInstallationRequest`, `extractInstallationId` and `installationTokenGood`. The new entry `@procedures/gh/app-token/node` signs the JWT of the App with RS256 (`signAppJwt`, `appJwtClaims`).
- @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/shell@0.71.1
  - @procedures/http@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/http@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/shell@0.70.11
  - @procedures/http@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/shell@0.70.10
  - @procedures/http@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/shell@0.70.9
  - @procedures/http@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/shell@0.70.8
  - @procedures/http@0.70.8

## 0.70.7

### Patch Changes

- 6a885f2: The new entry `@procedures/gh/states` reads the states of many pull requests and files with one GraphQL query. It has pure query builders and readers of the answers: `pullStatesQuery`, `pullStatesOf`, `fileStatesQuery` and `fileStatesOf`. It also has the compare path of a commit and the readers of its status: `commitComparePath`, `commitPlaceOf` and `commitPlaceOfRefusal`. `inBatches` splits a list for one query each. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/shell@0.70.7
  - @procedures/http@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/shell@0.70.6
  - @procedures/http@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/shell@0.70.5
  - @procedures/http@0.70.5

## 0.70.4

### Patch Changes

- 64413d1: The new entry `@procedures/gh/conditional-get` gives a conditional GET client of the REST API for scripts. Each GET sends `If-None-Match` with the stored ETag of its URL. The client stops under a floor of the rate limit, and it counts the calls of each caller name. The entry `@procedures/gh/conditional-get/node` gives a folder ETag store and a count file of JSON lines.
- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/shell@0.70.4
  - @procedures/http@0.70.4

## 0.70.3

### Patch Changes

- 243f781: The new module `behind-merge` gives the merge rule of a pull request that is behind its base branch, its reader on the REST client, and the action of the backstop after the merge.
- 40138ef: The new entry `@procedures/gh/time-zone` gives `ghTimeZoneEnv` and `ghChildEnv` with no other import. A script that starts gh can use them, and it does not load the procedures.
- 75bafdc: On Windows, each gh procedure gives `TZ=UTC` to gh when the host sets no `TZ`. Then gh starts no `tzutil`. The new functions `ghTimeZoneEnv` and `ghChildEnv` give the same environment to other programs that start gh.
- @procedures/client@0.70.3
  - @procedures/shell@0.70.3
  - @procedures/http@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/shell@0.70.2
  - @procedures/http@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/client@0.70.1
  - @procedures/http@0.70.1

## 0.70.0

### Minor Changes

- fcb8e9b: The packages take `@mark1russell7/service` `^0.13.7` in place of `^0.11.0`. Two changes of service come with it:
  
  - `run()` of service starts the OpenTelemetry context with `startNodeContext()` of `@mark1russell7/otel-ts`. The phase `flush the output` stops it. It starts nothing when `otel-ts` is not installed. It starts nothing when a part of the program registered a context first. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, no span leaves the process.
  - The profile `kubernetes()` of service has the phase `flush the output`.
  
  The option `telemetry` of `runProcedureHost()` starts the SDK of the app before `run()`. That SDK registers the context first, so the host does not change.
  
  The optional peer `@mark1russell7/otel-ts` of service is `^0.11.1` or later. Each of these versions needs the OpenTelemetry SDK 3 (`@opentelemetry/sdk-trace` 3, not `@opentelemetry/sdk-trace-base` 2). The optional peer `@mark1russell7/rigor-testkit` of `@procedures/notify` also takes `^0.2.0`.
  
  The version is a MINOR: before 1.0.0, a breaking change raises MINOR. The default of `run()` changes, and the peer range of `otel-ts` gets narrower.
  
  Migration:
  
  - An app that has `@mark1russell7/otel-ts` before `0.11.1` installs `^0.16.1` and the SDK 3 packages of its entries. The README of `otel-ts` gives the packages of each entry.
  - An app that does not want the context of service gives `run: { telemetry: false }` to `runProcedureHost()`, or `telemetry: false` to `run()` of service.
  - An app with its own profile from `kubernetes()` and its own phase `flush the output` removes that phase. Service throws for a second phase of the same name.

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/shell@0.70.0
  - @procedures/http@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/client@0.69.10
  - @procedures/http@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/shell@0.69.9
  - @procedures/http@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/shell@0.69.8
  - @procedures/http@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/shell@0.69.7
  - @procedures/http@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/shell@0.69.6
  - @procedures/http@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/shell@0.69.5
  - @procedures/http@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/shell@0.69.4
  - @procedures/http@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/http@0.69.3
  - @procedures/client@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/shell@0.69.2
  - @procedures/http@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/shell@0.69.1
  - @procedures/http@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/shell@0.69.0
  - @procedures/http@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/shell@0.68.19
  - @procedures/http@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/shell@0.68.18
  - @procedures/http@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/shell@0.68.17
  - @procedures/http@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/shell@0.68.16
  - @procedures/http@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/shell@0.68.15
  - @procedures/http@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/shell@0.68.14
  - @procedures/http@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/shell@0.68.13
  - @procedures/http@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/client@0.68.12
  - @procedures/http@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/shell@0.68.11
  - @procedures/http@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [a47f3df]
- Updated dependencies [c2899fe]
  - @procedures/http@0.68.10
  - @procedures/shell@0.68.10
  - @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/shell@0.68.9
  - @procedures/http@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/shell@0.68.8
  - @procedures/http@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/shell@0.68.7
  - @procedures/http@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/shell@0.68.6
  - @procedures/http@0.68.6

## 0.68.5

### Patch Changes

- ac864a7: The billing reads give the cost of each group of usage items. An item of a usage report has two new optional fields, `repository` and `organization`, when GitHub names them. `usageAmounts` adds the cost before the discounts, the discounts and the cost after them. `usageAmountsBy(items, key)` gives these sums for each key, for example each repository or each day, and `usageDay` gives the day of an item. `netAmountByProduct` gives the same sums as before.
- @procedures/client@0.68.5
  - @procedures/shell@0.68.5
  - @procedures/http@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/shell@0.68.4
  - @procedures/http@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/shell@0.68.3
  - @procedures/http@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/shell@0.68.2
  - @procedures/http@0.68.2

## 0.68.1

### Patch Changes

- 1a801e1: The root of `@procedures/gh` has the billing reads of GitHub: the usage report of an account and the budgets of an organization.
  
  - `billingUsageRequest` gives the request of the usage report of a user or of an organization, for a year, a month or a day.
  - `extractBillingUsage` reads the answer into items with the product, the SKU, the date, the quantity and the amounts in USD.
  - `netAmountByProduct` adds the net amounts of each product.
  - `organizationBudgetsRequest` and `extractOrganizationBudgets` read the budgets of an organization: the scope, the entity, the product, the amount and `stops`.
  - `readBillingUsage` and `readOrganizationBudgets` send the request with a `RestClient` and read the answer.
  - An extractor gives `undefined` for an answer that it cannot read. It does not give a part of a list.
  - `BILLING_PERMISSIONS` gives the permission of a fine-grained token for each endpoint: "Plan" (read) of the user, and "Administration" (read) of the organization.
- @procedures/client@0.68.1
  - @procedures/shell@0.68.1
  - @procedures/http@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/shell@0.68.0
  - @procedures/http@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/shell@0.67.0
  - @procedures/http@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/shell@0.66.0
  - @procedures/http@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/shell@0.65.0
  - @procedures/http@0.65.0

## 0.64.0

### Minor Changes

- 49b516e: The packages use `@mark1russell7/service` 0.10.0 and `@mark1russell7/algebra` 0.9.
  
  This is a breaking change. Before, a timer of service work (a backoff, a retry, a time-out) did not keep a Node process alive. A script ended while such a timer waited. After this change, the process waits for the timer, as it does for `setTimeout`.
  
  - The `realClock` of `@procedures/client` worked this way before. Its timers do not change.
  - The watch timers of service (checks, the watchdog, the sweeps) do not keep a process alive.
  - The heartbeat of the WebSocket client uses `unrefClock` of service. Its timers do not keep a process alive: the socket does.
  - A new end-to-end test runs a command with `main()` of `@procedures/mark` in a script. After the command, no timer keeps the script alive.
  
  Migration: a script that must end before a pending timer of service fires stops its work first. Close each client, host and transport, or abort the call. For a timer that only watches other work, give the service a clock made with `unrefClock` of `@mark1russell7/service/clock`.

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/shell@0.64.0
  - @procedures/http@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/shell@0.63.0
  - @procedures/http@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/shell@0.62.1
  - @procedures/http@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/shell@0.62.0
  - @procedures/http@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/shell@0.61.0
  - @procedures/http@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [d472a8b]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/shell@0.60.1
  - @procedures/http@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
  - @procedures/client@0.60.0
  - @procedures/http@0.60.0

## 0.59.1

### Patch Changes

- da643b7: A wait of the REST client for its limits keeps a Node process alive, as the request does.
  
  - Before, the timer of the wait did not keep the process alive. A script with a top-level `await` of two writes stopped during the wait of the second write, with the exit code 13.
  - The timers of the store and the limiters do not keep a process alive, as before.
  - When the caller gives the option `clock`, the waits use its timers, as before.
- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/shell@0.59.1
  - @procedures/http@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/shell@0.59.0
  - @procedures/http@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/shell@0.58.2
  - @procedures/http@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/shell@0.58.1
  - @procedures/http@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/shell@0.58.0
  - @procedures/http@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/shell@0.57.0
  - @procedures/http@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [7498bc1]
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/http@0.56.0
  - @procedures/shell@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- Updated dependencies [a86b44f]
  - @procedures/http@0.55.2
  - @procedures/client@0.55.2
  - @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- 3a8881e: `@procedures/gh` has a client of the REST API of GitHub for programs that send many requests: `createRestClient`. It sends each request with `httpRequest` of `@procedures/http`, so a request starts no process.
  
  - A GET with a stored answer is a conditional request with `if-none-match`. For an answer 304, the client gives the stored answer with the status 200.
  - A sliding window of `@mark1russell7/service/limiter` holds the secondary limit of 900 points in each minute. A request that changes data waits one second after the request before it.
  - After a refusal for the rate, the client sends no request until the time that GitHub gives in `retry-after` or `x-ratelimit-reset`.
  - No error text of the client has the token or the body of an answer.
  
  The package has two new dependencies: `@procedures/http` and `@mark1russell7/service`.
- @procedures/client@0.55.1
  - @procedures/shell@0.55.1
  - @procedures/http@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/shell@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/shell@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/shell@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/shell@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/shell@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/shell@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/shell@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/shell@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/shell@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/shell@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/shell@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/shell@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/shell@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/shell@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/shell@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/shell@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/shell@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/shell@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/shell@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/shell@0.47.1

## 0.47.0

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0
  - @procedures/shell@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/shell@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/shell@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/shell@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/shell@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/shell@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/shell@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/shell@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/shell@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/shell@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/shell@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/shell@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/shell@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/shell@0.35.1

## 0.35.0

### Patch Changes

- 0b0cb42: One CLI-tool runner in `@procedures/shell` (dedupe review F2, tracker item O60).
  
  PATCH: new exports `defineCliTool` and `./testing`, no break. Before 1.0.0, a feature raises the PATCH, and the fixed group shares one version.
  
  - The new entry `@procedures/shell/cli` gives `defineCliTool({ name, resolve, error })`. Its runner has `run`, `runJson`, `output`, `json`, `arg` and `shellInput`. Each command goes as argv to `shell.run` through `ctx.client`, never as a shell string.
  - The entry also gives `cliArg()`, `buildArgv()`, `parseJsonDocument()`, `parseJsonOutput()`, the shared result `CliToolOutput` with `cliToolOutputSchema()`, and the program lookup `nodeScript()`, `execPathProgram()` and `findInPath()`. The package root exports them too.
  - The new entry `@procedures/shell/testing` gives `fakeShell(results)`: the shell procedures with their real schemas, effects and root rules, and handlers that record each input. Use `shell.module` in `createRegistry()`, or `shell.client` as `ctx.client`.
  - gh, npm, pnpm, docker and `cli.run` run their program through `defineCliTool()`. Each procedure keeps its path, its schemas, its effects and its behavior. The exported helpers (`resolveNpm`, `resolvePnpm`, the output types and schemas) stay.
  - `PnpmCommandOutput`, `NpmCommandOutput`, `DockerCommandOutput` and `CliRunOutput` extend `CliToolOutput`. Their schemas come from `cliToolOutputSchema()`. The `stderr` description of pnpm and `cli.run` now also names the error message when the program did not start.
  - `@procedures/restic` and `@procedures/tailscale` re-export `buildArgv`, `parseJsonOutput`, `FLAG_NAME` and `ArgValue` from `@procedures/shell/cli`. The two copies of `argv.ts` are gone.
  - `@procedures/vite` and `@procedures/vitest` use `cliArg()` for their argument guard.
  - `SERVER-LAYERS.md` records the one run path of a CLI wrapper, and the reasons.
- Updated dependencies [0b0cb42]
  - @procedures/shell@0.35.0
  - @procedures/client@0.35.0

## 0.34.0

### Patch Changes

- fa1a61a: Less boilerplate in each procedure definition (dedupe review F1, tracker item O58).
  
  PATCH (pre-1.0): this change adds exports and deprecates names. It removes no export and changes no behavior.
  
  - `@procedures/client` has the new export `typed<T>()`. It is the one pass-through schema that gives only the type `T`.
  - `@procedures/client` has the new export `definePackage(name, procedures, requires?)`. It gives `{ module, register }` and registers nothing at the call. The new type `PackageDefinition` is its result.
  - `zodAdapter` is deprecated. `input()` and `output()` take each Standard Schema and infer its type, so a zod schema goes in directly.
  - `typedAnySchema` and `outputSchema` are deprecated. Use `typed<T>()`. They give the same pass-through schema.
  - The procedures of the packages give their zod schemas to `input()` and `output()` directly. The `.build() as AnyProcedure` casts are gone. The schemas, the types of the exports and the validation do not change.
  - `mark procedure new` writes `.input(<Name>InputSchema)` and `.output(<Name>OutputSchema)`, without `zodAdapter`.
  
  Migration:
  
  - Apps: no change at this time. The deprecated names work until the next MINOR.
  - Before the next MINOR, replace `zodAdapter<T>(schema)` with `schema`. To keep the check of a schema against a type, write `const schema: z.ZodType<T> = ...`.
  - Before the next MINOR, replace `typedAnySchema<T>()` and `outputSchema<T>()` with `typed<T>()`.
  - A parse-only object (`{ parse }`) in `zodAdapter` becomes a Standard Schema with a `~standard` property.
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0
  - @procedures/shell@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/shell@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/shell@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/shell@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/shell@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/shell@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/shell@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/shell@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/shell@0.27.8
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/shell@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/shell@0.27.6

## 0.27.5

### Patch Changes

- @procedures/shell@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/shell@0.27.4

## 0.27.3

### Patch Changes

- @procedures/shell@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/shell@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/shell@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/shell@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/shell@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/shell@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/shell@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/shell@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/shell@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/shell@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/shell@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/shell@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/shell@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/shell@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/shell@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/shell@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/shell@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/shell@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/shell@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/shell@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/shell@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/shell@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/shell@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/shell@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/shell@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/shell@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
- Updated dependencies [50d5453]
  - @procedures/client@0.14.1
  - @procedures/shell@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/shell@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/shell@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/shell@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/shell@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/shell@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/shell@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/shell@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/shell@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/shell@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/shell@0.9.2

## 0.9.1

### Patch Changes

- b5db4d8: The other procedures that reach files declare their rules under a root of the files in `metadata.fsRoot` (roadmap R33, tracker item O36). Without a root, nothing changes. PATCH: each procedure was refused under a root before, and now it is confined, or it is refused with a reason.
  
  - Confined: `s3.download` (`destPath`), `s3.presign` (no path input), `exif.read` (`path`), `privacyScan.files` (`paths`, `termsFile`, `allowFile`), `claude.read` and `claude.follow` (`outputFile`), and `manifest.generate` (`outputDir`).
  - Confined with no path input, because the store of the host holds the data: `schedule.add`, `schedule.list`, `schedule.remove`, `procedure.store`, `procedure.load` and `procedure.sync`.
  - Confined: each `gh.*` procedure starts gh in a working folder of the root, and the `dir` of `gh.run.download` is in the root. Its nested `shell.run` now runs under a root. `GIT_DIR` is the null device, so the git of gh finds no repository: give `repo`.
  - Refused, with the reason in the rules: `snapshot.create`, `snapshot.restore`, `snapshot.diff`, `iosBackup.*`, `claude.start`, `server.start`, `server.stop` and `server.status`.
- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/shell@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/shell@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/shell@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/shell@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/shell@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/shell@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/shell@0.5.0

## 0.4.0

### Minor Changes

- 2c02cf0: Three new procedures: `gh.workflow.run`, `gh.run.download` and `gh.api`.
  
  - `gh.workflow.run` starts a workflow run on a ref, with each input as `-f key=value`. When `gh` prints the URL of the new run, the output has `url` and `run`. It declares `writes: ["network"]`, and it is not destructive.
  - `gh.run.download` downloads the artifacts of a run into `dir`, by `names` or `patterns`. It declares `writes: ["fs"]`. `gh` does not replace a file that exists, so it is not destructive.
  - `gh.api` sends a request to the GitHub API and gives the parsed JSON as `data`. It always sends `--method` (default `GET`). A string field goes as `-f`, another value as `-F`. A JSON `body` goes as `--input` from a temporary file. `paginate` joins the pages of an array. `repo` goes to `gh` as `GH_REPO`.
  - The method of `gh.api` is an input, and `PUT` or `DELETE` can replace or remove data. Thus `gh.api` declares `writes: ["network"]` and is destructive.
  
  These procedures are not MCP tools.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [4c51727]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/shell@0.4.0

## 0.3.0

### Minor Changes

- 49de6a8: The GitHub CLI as procedures (roadmap R42). `@procedures/gh` has 13 procedures for pull requests, workflow runs, releases and issues: `gh.pr.list`, `gh.pr.view`, `gh.pr.checks`, `gh.pr.create`, `gh.run.list`, `gh.run.view`, `gh.run.rerun`, `gh.release.list`, `gh.release.view`, `gh.issue.list`, `gh.issue.view`, `gh.issue.create` and `gh.issue.comment`. Each one runs `gh` through `shell.run` with an argument list and no shell, and gives the JSON of `gh --json`. The reads change nothing. The writes declare `writes: ["network"]`.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/shell@0.3.0
