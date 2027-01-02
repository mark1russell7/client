---
"@procedures/gh": patch
---

The procedures of `@procedures/gh` give more of what `gh` tells, and lose less of it.

- `gh.pr.list`, `gh.issue.list`, `gh.release.list` and `gh.run.list` have the new field `cut`. It is true when GitHub has more items than the limit. Each call asks `gh` for one item more than its limit.
- `gh.pr.checks` gives the checks also when one of them is pending or red. Before, the call threw an error.
- `gh.pr.commits` names a pull request that GitHub does not find. Each GraphQL read starts again after a fault of GitHub that can pass.
- `gh.pr.verdict` writes one log record and counts one point of `gh.pr.verdicts` for each verdict.
- `gh.pr.hot-spots` takes only a day that exists for `since`.
- `gh.run.view` and `gh.run.list` have types for the known fields of a run.
- `gh.api` refuses a number that `gh` sends as a text, and tells you to give it in `body`. The error for an answer that is not JSON has the length of the text and its first character only.
- Each procedure refuses a repository with a part that is only dots, for example `../name`.
- `gh.run.log` reads the log in one pass. `outputLines` takes the groups of the new `readLogLines`.

PATCH: additions and repairs, before 1.0.0.
