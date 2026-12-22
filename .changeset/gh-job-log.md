---
"@procedures/gh": patch
---

The new entry `@procedures/gh/job-log` reads the log of a job of GitHub Actions. It has pure functions only: `jobLogLines`, `jobLogGroups`, `jobLogSteps`, `outputLines`, `firstOutput`, `stampOf` and `logLineText`. The lines that GitHub prints as the echo of a script are not output, so a search does not find the text of a command that did not run. The new procedure `gh.run.log` gives the steps and the output lines of one job. A patch, as the rule for 0.x gives for a new feature.
