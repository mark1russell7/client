---
"@procedures/gh": patch
---

Six new procedures read the state of pull requests and runs. `gh.pr.verdict` gives the result of the checks as one word. `gh.pr.stacks` gives the stacks of the open pull requests, and `gh.pr.restack` plans the steps for the children of a parent. `gh.pr.hot-spots` ranks the files that many pull requests change. `gh.run.skips` finds the green runs that skipped a job. `gh.call.parse` reads the words of a `gh api` command.

Their rules are pure functions in the new entries `/checks`, `/stack`, `/green-skips`, `/hot-spots` and `/api-words`. The entry `/run-reads` reads workflow runs through REST in the form of `gh --json`. The entry `/rate-hold` holds the reads of a process after a refusal for the rate. The entry `/states` has `pullFieldsQuery` and `isPullRef`.
