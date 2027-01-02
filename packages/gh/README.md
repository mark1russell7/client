# @procedures/gh

[![npm](https://img.shields.io/npm/v/@procedures/gh?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/gh)

```sh
npm install @procedures/gh
```

The GitHub CLI (`gh`) as procedures: pull requests, workflow runs, artifacts, releases, issues and the GitHub API. Each procedure runs `gh` through `shell.run` of `@procedures/shell`, with an argument list and no shell. The output is the JSON of `gh --json`.

`gh` must be on the `PATH`, with a login (`gh auth login`).

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `gh.pr.list` | The pull requests of a repository: state, author, base, head, search, limit | reads |
| `gh.pr.view` | One pull request | reads |
| `gh.pr.ref` | Read the ref of a pull request from a text, and write it in each form. It does not run `gh` | none |
| `gh.fault.kind` | Tell why a `gh` or `git` command did not read from GitHub, and if GitHub is away: code, stdout, stderr. It does not run `gh` | none |
| `gh.pr.checks` | The checks of a pull request | reads |
| `gh.pr.commits` | The newest commits of a pull request, with the count of parents and the committer time of each one | reads |
| `gh.pr.verdict` | The result of the checks of a pull request as one word, from the newest run of each check: pr | reads |
| `gh.pr.stacks` | The open pull requests with their depth and their parent in a stack: repo | reads |
| `gh.pr.restack` | The plan for the children of a pull request: the new base, the rebase and the push of each one. It runs no step | reads |
| `gh.pr.hot-spots` | The files that the most merged pull requests change: since, base, limit, top | reads |
| `gh.pr.create` | Open a pull request | writes |
| `gh.pr.mergeable` | The mergeable state of a pull request, read again until GitHub has it: pr, reads, waitMs | reads |
| `gh.commit.pulls` | The pull requests of a commit, read again until GitHub lists one: sha, reads, waitMs | reads |
| `gh.commit.rollup` | The state of all the checks of a commit, also of more than 100 checks: repo, sha | reads |
| `gh.commit.checks` | The check runs of a commit, read again until GitHub lists one: sha, reads, waitMs, limitMs, ageMs, incidents | reads |
| `gh.commit.run` | The newest workflow run of a commit for an event, read again until GitHub lists one: sha, workflow, event, reads, waitMs, limitMs, ageMs, incidents | reads |
| `gh.status.incidents` | The recent incidents of GitHub from its status page, and the incident at this time: services | reads |
| `gh.account.login` | The login of the user of the token | reads |
| `gh.account.repos` | All the repositories of the user of the token, of an organization or of a user: organization, user, visibility, mostPages | reads |
| `gh.run.list` | The workflow runs: workflow, branch, status, limit | reads |
| `gh.run.view` | One workflow run with its jobs | reads |
| `gh.run.rerun` | Run a workflow run again, or only its failed jobs | writes |
| `gh.run.download` | Download the artifacts of a run: names, patterns, folder | writes `fs` |
| `gh.run.log` | The steps, the error lines and the output lines of one job, without the echo of each script: job, contains, limit | reads |
| `gh.run.waiting` | The runs of a workflow that wait and that a merge can cancel, with the reason to hold the merge: repo, workflow | reads |
| `gh.run.tests` | The time of each test file of a run, from the logs of its jobs: run, name | reads |
| `gh.run.merged` | The open runs that test a commit of a merged pull request: pr | reads |
| `gh.run.skips` | The green runs of a workflow that skipped a job, and the longest streak: workflow, branch, limit | reads |
| `gh.run.head-minutes` | The job minutes of the pull request runs of a workflow, by the fate of their head: repo, workflow, from, to | reads |
| `gh.run.change` | The pull request and the start of the diff that a run of GitHub Actions examines: cwd, live. It does not run `gh` | reads `env`, `fs` |
| `gh.workflow.run` | Start a workflow run: workflow, ref, inputs | writes |
| `gh.workflow.group` | The runs that a start of a workflow cancels or waits for: workflow, ref, inputs. It starts no run | reads |
| `gh.workflow.schedule` | The cron lines of a workflow, the periods that GitHub dropped, and the problem of its newest runs: workflow, days | reads |
| `gh.workflow.faults` | The faults of a workflow file that cost minutes or let a gate pass by skip: text, rules. It does not run `gh` | none |
| `gh.release.list` | The releases of a repository | reads |
| `gh.release.view` | The release of a tag, or the latest release | reads |
| `gh.issue.list` | The issues: state, label, author, search, limit | reads |
| `gh.issue.view` | One issue, with its comments | reads |
| `gh.issue.create` | Open an issue | writes |
| `gh.issue.comment` | Add a comment to an issue or a pull request | writes |
| `gh.call.parse` | The endpoint, the method and the fields of the words of a `gh api` command. It does not run `gh` | none |
| `gh.api` | Send a request to the GitHub API: endpoint, method, fields, body, paginate | writes, destructive |

- A read declares `reads: ["network"]` and changes nothing. A write declares `writes: ["network"]`. It makes something new, so it is not destructive, and a second call makes a second one.
- Each procedure takes `repo` (owner/name), `cwd` and `timeoutMs`. Without `repo`, `gh` uses the repository of the folder.
- A value that `gh` reads as an argument (a number, a branch, a label) must not start with `-`. A title or a body is the value of its option, so it can start with `-`.
- A failed command throws an error with the exit code and the text of `gh`. For a command that something stopped, the field `end` of the error tells the cause, for example `end.timedOut`. `gh.pr.checks` reports a pending check as an error that tells you to ask again.

### Workflow runs and artifacts

- `gh.workflow.run` sends each input as `-f key=value`. When GitHub gives the new run, `gh` prints its URL. Then the output has `url` and `run`, the id of the run.
- Without `run` in the output, find the run with `gh.run.list`. Use the `workflow` and `branch` filters.
- `gh.run.download` writes the files of the artifacts into `dir`. It declares `writes: ["fs"]`.
- `gh` puts each artifact in a folder with its name. When the input selects one artifact, the files go directly into `dir`.
- `gh` does not replace a file that exists. The download then fails. Thus the procedure is not destructive.

### The times of the test files

`gh.run.tests` reads the log of each job of a run. A tool splits the test files over the jobs with these times, so no job is much longer than the mean.

```typescript
const { jobs, files } = await client.exec(["gh", "run", "tests"], { repo: "owner/name", run: 123, name: "test" });
// jobs: [{ job: 1, name: "test (1/4)", conclusion: "success", read: true, files: 210, seconds: 381.2 }]
// files: [{ file: "packages/a/src/x.test.ts", seconds: 12.4, tests: 31, failed: false, job: 1 }]
```

- The reader knows the file lines of vitest. `testFilesOfLog` of the entry `@procedures/gh/test-log` takes a pattern for a different test runner.
- A file with a failure has `failed: true`. Do not plan with its time: it can be the time limit of a test.
- A file that runs in several jobs has one entry for each job.

### Tools that merge pull requests and read GitHub

GitHub does not stop the runs of a branch when its pull request merges. `gh.run.merged` lists these runs and stops none of them.

A release workflow with a concurrency group keeps one pending run. The run of a new merge cancels it, and that release does not happen. `gh.run.waiting` finds such a run before the merge.

```typescript
const { waiting, hold } = await client.exec(["gh", "run", "waiting"], { repo: "owner/name" });
// { workflow: "release.yml", exists: true, waiting: [{ run: 123, status: "queued" }], hold: "a release run waits (123 queued)" }
```

These entries register no procedures. A tool uses them when it starts `gh` itself.

| Entry | What it gives |
|---|---|
| `@procedures/gh/release-runs` | `releaseRunArgs` gives the arguments of `gh`. `releaseReadOf` reads the result: the waiting runs, no such workflow, or no read. |
| `@procedures/gh/log-read` | `ghLogText`, `ghLogReader` and `ghLogAnswer` read a job log. When `gh` asks for the option `--allow-escape-sequences`, they read the log again with it. |
| `@procedures/gh/test-log` | `testFilesOfLog` gives the test files of a log with their times. `testFileOfLine` reads one line. |
| `@procedures/gh/read-fault` | `commandFault` and `answerFault` tell the kind of a fault: a time limit, a rate limit, a 5xx status, a 4xx status, no link or a cut answer. The field `away` tells that GitHub or the link is away. |
| `@procedures/gh/retry` | `retryRead` does a read again after a time limit, a 5xx status, no link or a cut answer. `isReadCall` tells if a call of `gh` only reads. |
| `@procedures/gh/calls` | `outsideCalls` gives each call a client span, a point of a histogram and a WARN record for a failure. Its option `judge` gives a failed call the error type, the attributes and the message of the caller. `describeGh` names a call of `gh` with no number and no commit. |

- An answer that does not read is not "no run waits". The procedure throws, and `releaseHold(null)` gives a reason to hold.

### The GitHub API

- `gh.api` always sends `--method`. The default is `GET`. Without this option, `gh` changes `GET` to `POST` when the call has fields.
- A string field goes as `-f`, and `gh` sends it as text. A number, a boolean or `null` goes as `-F`, and `gh` converts its type.
- `GET` sends the fields in the query. The other methods send them in the JSON body.
- `body` is a JSON value. The procedure writes it to a temporary file for `--input`, and removes the file after the call.
- `gh api` has no `--repo` option. The procedure gives `repo` to `gh` as `GH_REPO`. Then `gh` replaces `{owner}` and `{repo}` in the endpoint.
- The output is `{ data }`, the parsed JSON. An empty response (HTTP 204) gives `null`.
- With `paginate: true`, the pages of an array become one array. The pages of an object become an array of the pages.
- With `tries: 4`, a read starts again after a time limit, a 5xx status, no link or a cut answer. The default is one try.
- A 4xx status is an answer, so it ends the call at once. A write gets one try: after a 504, GitHub can have done it.
- The waits are 1 s, 2 s and 4 s, less a random part. The span attribute `gh.tries`, the metrics `gh.read.tries` and `gh.read.duration` and one WARN record for each new try show them.
- The method is an input, and `PUT` or `DELETE` can replace or remove data. Thus `gh.api` declares `writes: ["network"]` and keeps the default: destructive.

### The REST client

`createRestClient` is a client of the REST API for a program that sends many requests, for example a dispatcher of runners. It does not use `gh`, so a request starts no process.

```typescript
import { createRestClient } from "@procedures/gh";

const github = createRestClient({ token: () => readToken() });
const answer = await github.request({ method: "GET", path: "/repos/owner/name/actions/runs", query: { status: "queued" } }, signal);
```

- The client sends each request with `httpRequest` of `@procedures/http`, with its host policy and its limits of size and time.
- The token is a text, or a function that gives it before each request. A token of a GitHub App changes each hour.
- Each status is an answer: `{ status, body, cached, headers }`. The client throws only when it gets no answer, or when a wait is too long.
- `headers` has the next page (`link`), the budget, the scopes and the id of the request. A header that can hold a secret is not in it.
- An error page that is not JSON keeps its status, and `body` is its text. An answer 2xx that is not JSON throws a `RestBodyError`.
- A GET with a stored answer is a conditional request. For an answer 304, the client gives the stored answer with the status 200 and `cached: true`.
- GitHub does not count an answer 304 for the primary limit. The client keeps 1,000 answers. The option `cacheEntries` changes the count.
- A sliding window of `@mark1russell7/service/limiter` holds the secondary limit: 900 points in each minute.
- A GET costs 1 point. A POST, a PUT, a PATCH or a DELETE costs 5 points, and it waits one second after the write before it.
- After a refusal for the rate (429, or 403 with a sign of the rate), the client waits the time of `retry-after` or until `x-ratelimit-reset`. The answer has this wait in `retryAfterMs`.
- GitHub counts `core`, `search`, `graphql` and other resources apart. An empty budget of one resource holds only the requests of that resource. A secondary refusal holds all.
- With no time in the headers, the wait is one minute. Each refusal in a sequence doubles it, to 16 minutes.
- A request whose wait is longer than `maxWaitMs` (60 seconds) throws a `RestRateError` at once, and sends nothing.
- The client refuses a path with a query, a segment `.` or `..`, a backslash or a space. Thus a request stays on its endpoint.
- No error text of the client has the token or the body of an answer.
- `state()` gives the counts of the client: the requests, the answers 304, the refusals for the rate and the wait. `resources` has the calls left and the wait of each resource.

### The conditional GET client of a script

`createConditionalGet` is a client for a script that reads the REST API in many calls. The entry `@procedures/gh/conditional-get` holds it.

```typescript
import { createConditionalGet } from "@procedures/gh/conditional-get";
import { fileCountSink, fileEtagStore } from "@procedures/gh/conditional-get/node";

const github = createConditionalGet({
  by: "nightly-report",
  token: () => readToken(),
  store: fileEtagStore({ dir: etagFolder }),
  sink: fileCountSink(countFile),
});
const runs = await github.get("repos/owner/name/actions/runs?per_page=100");
await github.flush();
```

- The caller gives the token and the fetch. The default fetch is the global `fetch`. The client does not print the token at any time.
- Each GET sends `If-None-Match` with the stored ETag of its URL. An answer 304 gives the stored body, and GitHub does not count it.
- The store is the interface `EtagStore`. `memoryEtagStore` is the default. `fileEtagStore` keeps one file for each URL in a folder.
- Processes can share one folder. A prune keeps the newest 3,000 files and 128 MiB.
- Each answer gives the budget in `x-ratelimit-remaining`. Under the floor (1,000 calls), the next GET throws `RestFloorError` before its call.
- After a refusal for the rate, `RestGetError` has the wait in `waitMs`. Until its end, each GET throws the same error before its call.
- The hold goes to `onHold` first, so a host can record it. After the reset of the window, the GETs start again.
- `guard(what, cost)` reads `rate_limit`, which does not count. It throws `RestFloorError` when fewer than `floor + cost` calls are left.
- The client counts its calls and its answers 304 for its caller name `by`. Each minute, it gives a `CallCountRecord` to the sink.
- `flush()` writes the record of the open span. `fileCountSink` adds each record to a file as one JSON line.
- A meter reads the file with `readCallCountFile`, and `callsByCaller` adds the calls of each caller name in a span.
- `conditionalGetRequest`, `readConditionalReply`, `rateBudgetOf` and `rateLimitResources` are the pure parts. They need no fetch.

### The meter of the GraphQL calls

GitHub has a budget for GraphQL that is apart from the budget of the REST calls. `createGraphqlMeter` counts and guards the GraphQL calls of a REST client. The entry `@procedures/gh/graphql-meter` holds it.

```typescript
import { createRestClient } from "@procedures/gh";
import { fileCountSink } from "@procedures/gh/conditional-get/node";
import { createGraphqlMeter } from "@procedures/gh/graphql-meter";

const meter = createGraphqlMeter({ by: "nightly-report", sink: fileCountSink(graphqlCountFile) });
const github = createRestClient({ token: () => readToken(), transport: meter.transport });
const answer = await github.request({ method: "POST", path: "/graphql", body: { query } }, signal);
await meter.flush();
```

- The meter is a transport. It counts each `POST /graphql` for its caller name `by`, and each other request passes through.
- Before the first call it reads `rate_limit`, which does not count. Then each answer gives the budget.
- Under the floor (1,000 points), the next call throws `GraphqlFloorError` before it starts. The hold goes to `onHold` first.
- The records have the format `CallCountRecord`. Use a file of its own, so that no sum mixes the two budgets.
- `calls` counts the requests. One GraphQL request can cost more than one point.

### The billing reads

The billing reads give the usage report of an account and the budgets of an organization. Each read has a request builder and an extractor, so a caller can send the request with its own client.

```typescript
import { createRestClient, netAmountByProduct, readBillingUsage } from "@procedures/gh";

const github = createRestClient({ token: () => readToken() });
const items = await readBillingUsage(github, { kind: "organization", login: "lab" }, { year: 2026, month: 11 }, signal);
const cost = items === undefined ? undefined : netAmountByProduct(items).get("actions");
```

| Function | Request | Permission of a fine-grained token |
| --- | --- | --- |
| `billingUsageRequest` with the kind `user` | `GET /users/{username}/settings/billing/usage` | The user permission "Plan", read |
| `billingUsageRequest` with the kind `organization` | `GET /organizations/{org}/settings/billing/usage` | The organization permission "Administration", read |
| `organizationBudgetsRequest` | `GET /organizations/{org}/settings/billing/budgets` | The organization permission "Administration", read |

- `BILLING_PERMISSIONS` gives the same permissions as data.
- The period of a report is a year, a month of a year or a day of a month. The query has the numbers with no zero before them.
- `extractBillingUsage` gives the items of a report: the product, the SKU, the date, the quantity and the amounts in USD.
- An item also has its `repository` and its `organization`, when GitHub names them.
- `extractOrganizationBudgets` gives each budget: the scope, the entity, the product, the amount and `stops`. `stops` is true when GitHub stops the paid use at the limit.
- An extractor gives `undefined` for an answer that it cannot read. A status that is not 200, a body of a different shape and a list with a next page are such answers. It does not give a part of a list.
- `netAmountByProduct` adds the net amounts of each product.
- `usageAmounts` gives the sums of some items: the count, the cost before the discounts (`gross`), the discounts and the cost after them (`net`).
- `usageAmountsBy(items, key)` gives these sums for each group. The key of an item names its group, and an item with the key `undefined` is in no group.
- `usageAmountsBy(items, (item) => item.repository)` gives the cost of each repository. `usageAmountsBy(items, usageDay)` gives the cost of each day.
- A sum is `undefined` when an item has no such amount. A sum of a part of the items is not a result.
- A builder throws a `RangeError` for a text that is not a valid login of GitHub, or for a period that is not valid. Thus a request stays on its endpoint.
- GitHub gives the usage report only to an account on the enhanced billing platform.

### The lists

```typescript
import { createRestClient, readAccountRepositories, readRestPages, readViewerLogin } from "@procedures/gh";

const github = createRestClient({ token });
const login = await readViewerLogin(github, signal);
const mine = await readAccountRepositories(github, { kind: "viewer" }, { visibility: "private" }, signal);
const secrets = await readRestPages(github, "/repos/octo/app/actions/secrets", { key: "secrets" }, signal);
```

- `readRestPages` gives the items of all the pages of a list, with 100 items in each page. `key` names the list in the body.
- `readAccountRepositories` gives the repositories of the user of the token, of an organization or of a user.
- GitHub gives only the public repositories of a user by the login. For your private repositories, use the kind `viewer`.
- `readViewerLogin` gives the login of the user of the token.
- A read gives `undefined` for a list that it cannot read to its end. It does not give a part of a list.
- For a transport of your own, `restPageRequest` gives the request of one page and `extractRestPage` gives its items and its next page.
- `readPages` is the loop over the pages. It also reads a connection of GraphQL, with a cursor as the name of a page.
- The metric `gh.list.reads` counts the lists by their outcome. A list with no whole read writes a WARN record.
- A list has at most 30 pages. `mostPages` changes this count.

### The installation tokens of a GitHub App

A GitHub App gets a token for one installation with a JWT. The token is good for one hour. It can use only the repositories and the permissions of its request.

```typescript
import { createInstallationToken, createRestClient } from "@procedures/gh";
import { signAppJwt } from "@procedures/gh/app-token/node";

const app = createRestClient({ token: () => signAppJwt({ issuer: clientId, privateKeyPem, nowMs: Date.now() }) });
const token = await createInstallationToken(app, { installationId, repositories: ["client"], permissions: { contents: "write" } }, signal);
```

- `installationTokenRequest` gives `POST /app/installations/{installation_id}/access_tokens`. It needs at least one repository and one permission. Without them, GitHub gives the token all the repositories and permissions of the installation.
- The builder sorts the repositories and the permissions, and removes a repository that is in the list two times.
- `extractInstallationToken` gives the token, its end in milliseconds, its permissions and its repositories. It gives `undefined` for a status that is not 201.
- `repositoryInstallationRequest` and `extractInstallationId` find the installation of the App on the account of a repository.
- `installationTokenGood(token, nowMs)` is true until 5 minutes before the end of the token.
- `signAppJwt` of the entry `/app-token/node` signs the JWT with RS256. The issue time is 60 seconds in the past, and the JWT ends 540 seconds after the time of the signature. GitHub refuses a JWT with a life of more than 10 minutes.
- The key is input data. The module does not read a file, and an error message does not contain the key.

### The merge rule of a branch that is behind

A green pull request that is behind its base branch has CI on an old base. `readBehindMerge` tells if a merge with no new build is safe.

```typescript
import { BEHIND_MERGE_DEFAULTS, behindMergeTargetOf, comparePath, readBehindMerge, restBehindMergeGet } from "@procedures/gh";
import { realClock } from "@mark1russell7/service/clock";

const get = restBehindMergeGet(github, signal);
const compare = await get(comparePath("/repos/owner/name", "main", headSha));
const target = behindMergeTargetOf("/repos/owner/name", 42, compare.data, Date.now());
const verdict = target === undefined ? undefined : await readBehindMerge(BEHIND_MERGE_DEFAULTS, { get, clock: realClock }, target);
```

The caller reads the checks of the head first. Then the rule merges only when each of these facts holds:

1. The commit of the merge base is 24 hours old or newer. The count of the commits behind is no limit.
2. The commits behind change no blocked file. The default policy blocks the install files of npm and pnpm, and the workflow files.
3. GitHub can merge the branch. The reader reads `mergeable` again for a null, at most 5 times, with 10 seconds between the reads.
4. The first parent of the test merge commit is the current head of the base branch.

- A list of 300 files or more can leave out files, so the rule counts it as a change.
- A failed read stops the merge. Each decision has a code and a reason.
- `BehindMergePolicy` gives the limits, the blocked files, the reads and the backoff. A caller gives its own policy.
- `behindMerge` is the pure rule. `behindMergeNoRead` gives the decisions that need no read.
- `backstopAction` gives the action after such a merge, from the CI of the merge commit and of its first parent.
- A red merge commit on a green parent gets the action `revert`. A red parent did not come from the merge.

### The reads that GitHub answers late

GitHub computes some answers in the background. The first read of `mergeable` is `null`. A new commit has no pull request, no check and no run for some seconds. None of these values is an answer.

```typescript
import { httpIncidentsSend, LATE_READ_DEFAULTS, openIncident, readHeadChecks, readMergeable } from "@procedures/gh";

const io = { get, clock: realClock, signal, incident: () => openIncident(httpIncidentsSend) };
const { state } = await readMergeable(LATE_READ_DEFAULTS, io, { repoPath: "/repos/owner/name", number: 42 });
const { checks } = await readHeadChecks({ ...LATE_READ_DEFAULTS, reads: 7, limitMs: 60_000 }, io, { repoPath: "/repos/owner/name", sha });
```

| Function | The fact |
| --- | --- |
| `readMergeable` | The mergeable state, the head and the test merge commit of a pull request |
| `readCommitPulls` | The pull requests of a commit |
| `readHeadChecks` | The check runs of a commit, from all the pages |
| `readPushRun` | The newest workflow run of a commit for an event |
| `lateRead` | A read of your own |

Each result has the count of the reads and the time of each read. When GitHub gives no answer, the state tells the reason:

- `not-yet`: the time limit is not over. Read again later.
- `incident`: GitHub has an incident, and the result has its name and its page.
- `unknown`: GitHub gave no answer in the reads. The caller gave no read of the incidents, or GitHub has no incident.

None of these states is a no. Do not use `unknown` as a conflict, as a green head or as a commit with no pull request.

- The policy has the count of the reads, the backoff and the time limit `limitMs`. The default is 5 reads with 10 seconds between them and no limit.
- Give sufficient reads to come to the limit. When the reads end before it, the state is `not-yet`, and no function asks for the incident.
- A caller that reads one time in each of its rounds gives one read, a limit and `ageMs`. The value `ageMs` is the time from the event to this call. The procedures have the input `ageMs` too.
- A merged or closed pull request gives `closed` at the first read, because GitHub computes no state for it.
- The loop is `retry` of `@mark1russell7/service` on the clock of the caller, so a test has no real wait.
- The metric `gh.late.duration` has the time of each late read by its fact and its outcome. A fact that did not come writes a WARN record.
- The procedures `gh.pr.mergeable`, `gh.commit.pulls`, `gh.commit.checks` and `gh.commit.run` read through `gh api`. A fault of GitHub that can pass, for example a 5xx status, is no answer, so they read again. Each other failed command stops them at once with its error.
- These procedures read the status page of GitHub only with the input `incidents: true`.

### The incidents of GitHub

- `readIncidents` reads the recent incidents from the status page of GitHub. The caller gives the send. `httpIncidentsSend` sends with no token.
- A failed read gives `undefined`, not an empty list.
- `INCIDENT_RULE` has the incidents of Actions and Pages. `LATE_FACT_INCIDENT_RULE` also has the pull requests, the webhooks and the API.
- `incidentAt` gives the incident of a time. Its window starts 30 minutes before the incident and ends 15 minutes after it.
- `incidentLookup` reads the incidents one time, at its first use.

### The time zone of gh on Windows

On Windows, gh starts `tzutil` two times to find the local time zone when `TZ` is not set. Thus each start of gh starts 3 processes.

- Each gh procedure gives `TZ=UTC` to gh on Windows when the host sets no `TZ`. Then gh starts only itself.
- A `TZ` of the host stays. On the other systems, the procedures add no variable.
- `ghTimeZoneEnv()` gives the variables to add, and `ghChildEnv()` gives the full environment of a gh child process.
- A program that starts gh with its own environment uses `ghChildEnv()`. The entry `@procedures/gh/time-zone` imports no other module:

```typescript
import { ghChildEnv } from "@procedures/gh/time-zone";

execFileSync("gh", ["pr", "list", "--json", "number"], { env: ghChildEnv({ ...process.env, GH_PROMPT_DISABLED: "1" }) });
```

- With `TZ=UTC`, the times in the text of gh are in UTC. The JSON of gh has the same times as before.

### The ref of a pull request as text

The entry `@procedures/gh/pull-ref` reads and writes the ref of a pull request. It has pure functions only, and it imports no other module.

```typescript
import { findPullRefs, formatPullRef, parsePullRef } from "@procedures/gh/pull-ref";

parsePullRef("https://github.com/Owner/name/pull/12/files"); // { repo: "owner/name", number: 12 }
parsePullRef("#12"); // { number: 12 }
formatPullRef({ repo: "owner/name", number: 12 }, "short"); // "owner/name#12"
findPullRefs("After owner/a#1, merge #2.", { repo: "owner/b" }); // owner/a#1 and owner/b#2
```

- `parsePullRef(text)` reads `12`, `#12`, `owner/name#12`, the URL of the page and the URL in the REST API. The whole text must be the ref, or the result is `undefined`.
- The repository is in lower case, because GitHub compares it with no case. It is absent when the text does not name it.
- `formatPullRef(ref, form)` writes the form `number`, `hash`, `short` or `url`. The parser reads each form back.
- `findPullRefs(text, options)` gives each pull request that a longer text names, one time. The option `owner` adds `name#12`, and the option `repo` adds `#12` and `PR 12`.
- The parser reads the host `github.com` only. The URL of an issue is not a ref of a pull request.

### The states of many pull requests, files and commits

The entry `@procedures/gh/states` reads the states of many pull requests or files with one GraphQL query. It has pure functions only, and it imports no other module.

- `pullStatesQuery(pulls)` gives the text of a query and the key of each alias. One query reads many repositories.
- `pullStatesOf(answer, keys)` gives `merged`, `open`, `closed` or `missing` for each pull request. Only the error `NOT_FOUND` gives `missing`, so give the function the whole answer with its field `errors`. With no data, and for each other error, the state is `null`.
- `pullFieldsQuery(pulls, fields)` asks for the fields that you name, with the same aliases. `isPullRef(pull)` tells if GitHub can have such a pull request.
- `pullCommitsQuery(pulls, last)` and `pullCommitsOf(answer, keys)` read the newest commits of each pull request. Each one has its id, first line, count of parents, committer time and author.
- `readPullCommits(pulls, send, last)` does the two steps in batches. `send` is your transport: it sends one query and gives the parsed answer.
- `newestCommit(commits, { merges: false })` gives the commit with the latest committer time that is not a merge commit.
- `fileStatesQuery(files)` and `fileStatesOf(answer, keys)` tell if the default branch has each path.
- `commitComparePath(repo, sha)` gives the REST path of the compare of a commit with the default branch. `commitPlaceOf(status)` reads its field `status`.
- `inBatches(list)` splits a list into batches of `STATES_BATCH` items, one query each.

The caller sends each query with its own transport:

```typescript
import { inBatches, pullStatesOf, pullStatesQuery } from "@procedures/gh/states";

for (const batch of inBatches(pulls)) {
  const { query, keys } = pullStatesQuery(batch);
  const answer = JSON.parse(execFileSync("gh", ["api", "graphql", "-f", `query=${query}`], { encoding: "utf8" }));
  for (const [key, state] of pullStatesOf(answer, keys)) states.set(key, state);
}
```

### The log of a job

The entry `@procedures/gh/job-log` reads the log of a job of GitHub Actions. It has pure functions only, and it imports no other module.

GitHub prints the script of each run step in the log, in a group that starts with `##[group]Run `. Those lines are the source of the step, not its output. A search in the full log finds the text of each `echo` command, also when the command did not run.

- `jobLogLines(log)` gives each line with its time stamp and its text. The text has no time stamp and no color code.
- `outputLines(lines)` gives the lines with no echo of a script. A group with no end keeps its lines.
- `firstOutput(lines, pattern)` gives the first output line that matches a pattern.
- `jobLogGroups(lines)` gives each group: its title, its first line and its last line.
- `jobLogSteps(lines)` gives the span of each step: its title, its lines and its seconds.
- `jobLogErrors(lines, rule)` gives the error lines: each text one time, with its step and its time stamp. `JOB_LOG_ERROR_RULE` is the usual rule.
- `stampOf(line)` and `logLineText(line)` read one line.

A log can have many megabytes. `readJobLog(chunks, rule)` takes the log as a stream of texts or bytes, for example the body of a `fetch` answer. It gives the groups, the steps and the error lines, and it keeps no line. The places of the cuts do not change the result. When the stream breaks, the function throws the error of the stream. `jobLogLineReader()` gives the lines of such a stream.

```typescript
import { firstOutput, jobLogLines, readJobLog } from "@procedures/gh/job-log";

const pushed = firstOutput(jobLogLines(log), /^Pushed (\S+)/)?.match[1];
const { steps, errors } = await readJobLog(answer.body);
```

The procedure `gh.run.log` reads the log of a job through `gh` and gives the same output lines. It also gives at most 20 error lines, and their full count in `errorTotal`. The lines that GitHub marked come first in the choice. `gh.run.view` gives the ids of the jobs.

### The checks, the stacks and the runs as data

These entries hold the rules of the procedures above. They have pure functions only: a caller gives them the JSON of `gh` or of the API.

| Entry | What it gives |
|---|---|
| `@procedures/gh/checks` | `checkVerdict` gives one word for a list of checks. `newestResults` is the one rule for the newest result of each check, and `latestChecks` is an older name of it. `effectiveRollupState` gives the state of a head from its GraphQL rollup. |
| `@procedures/gh/rollup` | `readRollupState` gives the state of a commit from all the pages of its checks. `rollupPageRequest` and `extractRollupPage` are the request and the answer of one page. The caller gives the send of a GraphQL request. |
| `@procedures/gh/late-reads` | `lateRead` reads a fact again until GitHub gives it, or tells why there is none. `readMergeable`, `readCommitPulls`, `readHeadChecks` and `readPushRun` are its reads. |
| `@procedures/gh/incidents` | `readIncidents` and `openIncident` read the incidents of GitHub. `incidentLookup` reads them one time, at its first use. The caller gives the send of the request. |
| `@procedures/gh/stack` | `stackTrees` puts the open pull requests in trees. `retargetPlan` gives the steps for the children of a parent. A parent from a fork has no children. `commandText` gives a command for a shell, with each word in quotes when necessary. `openPrListArgs` and `parentViewArgs` give the arguments of `gh`. |
| `@procedures/gh/green-skips` | `greenSkipOf` finds the skipped jobs of a green run. `countGreenSkips` and `longestSkipStreak` count them over many runs. |
| `@procedures/gh/hot-spots` | `rankHotSpots` ranks the files that many pull requests change. `prCommitsOf` reads the log of git in `PR_LOG_FORMAT`. |
| `@procedures/gh/run-reads` | `runRead` gives the REST path of a `gh run list` or a `gh run view`. `readRuns` gives the answer in the form of `gh --json`. |
| `@procedures/gh/rate-hold` | `rateHold` holds the reads of a process after a refusal for the rate, and sends them again. Give it the resource of a read, for example `graphql`, and that read waits only for its own budget. |
| `@procedures/gh/api-words` | `ghApiArgs` and `ghApiMethod` read the words of a `gh api` command, for a guard that decides about it. |

```typescript
const { verdict, failed, pending } = await client.exec(["gh", "pr", "verdict"], { repo: "owner/name", pr: "42" });
const { steps } = await client.exec(["gh", "pr", "restack"], { repo: "owner/name", pr: "42" });
```

- GitHub keeps the cancelled run of a check next to its new run. `gh.pr.verdict` reads only the newest run of each check, so an old cancelled run is no failure.
- A check is its workflow and its name. Two workflows can have a job with the same name, and a green one does not hide a red one.
- A red job stays red when a newer run of its workflow skips the job or does not have it. Only a newer result of the job replaces it.
- The plan of `gh.pr.restack` has a rebase only after the merge of the parent. Before that, the old commits of the parent are still in the branch.
- `gh.pr.hot-spots` reads at most 500 pull requests, and more is an error. GitHub gives 100 files for each pull request. The field `cut` names each one that can have more.
- A green run can have a skipped job, because GitHub counts a skipped job as a success. `gh.run.skips` finds these runs, with one read of the jobs for each run.
### Workflow files, their groups and their schedules

| Entry | What it gives |
|---|---|
| `@procedures/gh/dispatch-group` | `dispatchGroups` tells which runs a start cancels or waits for. A group with `queue: max` keeps its waiting runs, so a start there cancels none of them. It takes the expression reader of `@mark1russell7/conventions`. |
| `@procedures/gh/workflow-rules` | `pathFilterFaults`, `lockFilterFaults` and `paidRunFaults` read the text of a workflow. `filterMatches` reads the path patterns of GitHub. |
| `@procedures/gh/scheduled-runs` | `cronTimes` gives the times of cron lines. `schedulePeriods` and `dropRecord` count the periods that GitHub dropped. `scheduleProblem` names the first problem: a workflow that is off, then missing periods, then red runs. |
| `@procedures/gh/cron-history` | `cronVersions` reads the cron lines of many files at each time of the past. `cronSlots` gives the times of each version. |
| `@procedures/gh/head-minutes` | `headMinutes` counts the minutes of the cancelled runs, and of the green runs on a head that a later push replaced. `readHeads` stops when the search has more than the 1,000 pull requests that GitHub gives. |
| `@procedures/gh/run-change` | `changeOfRun` gives the pull request and the start of the diff of a run. `liveBodyOf` reads the body that the pull request has at this time. |

```typescript
import { filterMatches, lockFilterFaults } from "@procedures/gh/workflow-rules";
import { parseYaml } from "@procedures/json";

const faults = lockFilterFaults(text, parseYaml);
const starts = filterMatches(["packages/**", "!**/*.md"], "packages/gh/src/rest.ts");
```

- `gh.workflow.group` reads the group with `@mark1russell7/conventions`. That package is an optional peer dependency, so install it for this procedure.
- The verdict `unknown` tells that the group depends on an input. The API of GitHub does not give the inputs of a run.
- A newer run replaces a run that waits, and its inputs are then lost. The field `waitFirst` names the run to wait for.
- `gh.workflow.schedule` counts from the last change of the cron lines. A period from before that change is not a dropped run.
- GitHub can start a scheduled run late. A period counts as dropped only after a time of grace.
- `gh.run.change` fails when a read fails, so a gate does not pass a change that it did not examine.
- With `live`, it reads the body with `GH_TOKEN` or `GITHUB_TOKEN`. The request goes only to the host of `GITHUB_API_URL`.
- Each decision of `gh.run.change` is one log record and one point of the counter `gh.run.change.decisions`. The record does not have the body.

### Limits of the checks and the runs

- `runRead` gives `null` for each option that REST does not have. The caller then uses `gh`.
- `rateHold` waits at most 75 minutes in total. Then the caller gets the refusal. The option `budgetMs` changes this limit.

## Use

```typescript
import { createRegistry, Client } from "@procedures/client";
import ghModule from "@procedures/gh/module";

const client = new Client(transport).useRegistry(createRegistry(ghModule));
const { items } = await client.exec(["gh", "run", "list"], { repo: "owner/name", status: "failure" });
```

```sh
mark gh run list --repo owner/name --status failure
```

```typescript
const { run } = await client.exec(["gh", "workflow", "run"], { workflow: "ci.yml", ref: "main", inputs: { shards: "4" } });
const { data } = await client.exec(["gh", "api"], { endpoint: "repos/{owner}/{repo}/pulls", repo: "owner/name", paginate: true });
```

## The root of the files

Under the root of a host (`mark --fs-root`, `procedure-server --fs-root`, `MCP_FS_ROOT`), each gh procedure starts gh in a working folder of the root. The default `cwd` is the root. The `dir` of `gh.run.download` starts at `cwd`, and it must be in the root. `GIT_DIR` is the null device, so the git of gh finds no repository: give `repo`. gh reads its own login in the home folder.

## Tests

`pnpm --filter @procedures/gh test` runs the procedures with a fake shell. The tests examine each argument list, the JSON of `gh`, the failures and the values that cannot become options.

The tests of the REST client use a fake transport and a fake clock. They examine the headers, the stored answers, the window of points, the waits after a refusal and the checks of a path.

The tests of the conditional GET client use a fake fetch, a fake clock and a temporary folder. They examine the ETags, the floor and the count records.

The tests of the merge rule examine each combination of the facts. A fake reader on a fake clock examines the order of the reads and the waits.

The tests of the time zone set the platform of the process to `win32`. They examine the environment that each gh procedure gives to gh.
