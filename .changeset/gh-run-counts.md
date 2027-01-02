---
"@procedures/gh": patch
---

`@procedures/gh` counts the runs, the minutes and the files of pull requests correctly.

- `noneRan` of a green run is true only when each job was skipped. Before, a job that failed and continued counted as no work.
- The summary of the skipped jobs has one line for each job, and no name and no reason writes Markdown.
- `headMinutes` has the new fates `open`, `skipped` and `other`. Before, such runs counted as `failed`.
- A run of a commit in two pull requests is `replaced` only when each of them has a later head.
- `prCommitsOf` reads the real path of a file with a name that git puts in quotes.
- `hotSpotWarnings` names the limit and the days of the rank.

PATCH: additions and repairs, before 1.0.0.
