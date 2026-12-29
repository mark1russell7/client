---
"@procedures/gh": patch
---

One reader of a job log, and one reader of a list with many pages.

The reader of a job log takes the log as a stream, and it finds the error lines:

- `readJobLog(chunks, rule)` of `@procedures/gh/job-log` reads a log that comes in chunks of text or bytes. It gives the groups, the steps with their time stamps, and the error lines. A cut at any place gives the same result, and the function keeps no line. When the stream breaks, it throws the error of the stream.
- `jobLogErrors(lines, rule)` gives the error lines of a log, each one time, with its step. The echo of a script is not an error line. `JOB_LOG_ERROR_RULE` is the usual rule.
- `jobLogLineReader()` gives the lines of a stream.
- `gh.run.log` has the new output `errors`: the first 20 error lines. Its span has the count of the lines, the steps and the error lines.

The readers of lists have one loop over the pages, also for the checks of a commit:

- The new entry point `@procedures/gh/rollup` has `readRollupState(send, ref, options)` and `readRollup`. They read all the pages of the checks. Before, `effectiveRollupState` got one page of 100 checks, and a longer list with a replaced red run stayed red.
- `rollupPageRequest` and `extractRollupPage` are the request and the answer of one page. `ROLLUP_SELECTION` now also selects `pageInfo`.
- `restPageRequest`, `extractRestPage` and `extractAccountRepositories` do the same for a list of the REST API. `readPages` is the loop. It counts each list in the metric `gh.list.reads`.
- The new procedures are `gh.commit.rollup`, `gh.account.login` and `gh.account.repos`. A list that is not whole is an error.
- `urlTemplate` puts `{org}` and `{username}` in the paths of `/orgs` and `/users`, so a metric names no account.
