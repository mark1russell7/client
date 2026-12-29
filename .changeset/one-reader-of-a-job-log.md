---
"@procedures/gh": minor
---

One reader of a job log, one reader of a list with many pages, and one late read of a fact that GitHub gives after the event.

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
