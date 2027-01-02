---
"@procedures/gh": patch
---

`@procedures/gh` has a procedure for the merge rule, and three new entries.

- `gh.pr.behind` tells if a green pull request that is behind its base branch can merge with no new build. It reads only, and it gives the code and the reason of the decision.
- Each decision of `gh.pr.behind` is one log record and one point of the counter `gh.pr.behind.decisions`.
- The entries `/rest`, `/app-token` and `/behind-merge` give these modules with no load of the whole package.
- The REST client loads the HTTP client at its first exchange. A caller with its own transport does not load it.
- The merge rule also stops at a change in `.github/actions/`, and at an age of the merge base that is not a finite number.
- The README names each value of each entry, the effects of each procedure and the procedures that do not run `gh`. Its examples run.

PATCH: additions and repairs, before 1.0.0.
