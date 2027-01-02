---
"@procedures/gh": patch
---

The schedules of `@procedures/gh` know time zones, leap days and each form of YAML.

- `cronLines`, `hasDispatchTrigger`, `workflowName` and `nightlyTickTimes` take a YAML parser in `options.parse`. Then they read the document and not the lines. `versionsOf` and `versionsFromAnswer` take the same option.
- A schedule with the key `timezone` has its times in that zone. `cronSchedules` gives the schedules with their zones, and a line of `cronLines` starts with `CRON_TZ=`.
- `cronPeriodMs` gives the distance of the next two times for a schedule that runs less than one time in two years. A schedule of each minute needs no list of two years.
- `scheduleProblem` has the new kind `never` for a cron line that does not read or never runs. The key of a schedule with no run has the file of the workflow.
- The limits of the checks are parameters with the default `SCHEDULE_LIMITS`.
- The form `1/2` of a weekday does not add Sunday.
- `gh.workflow.schedule` dates the cron lines by the commit that made them, tells a red streak for each window, reads all the green runs of the window, and does not count a period in the first hour after a change. The new field `greensCut` tells when the window has more green runs than it reads.
- `gh.workflow.group` names each other workflow file with the same group in the new field `sharedWith`.
- `gh.run.merged` lists the runs of a fork whose branch has the name of the base branch. It and the two procedures of a workflow compare the count of GitHub, so a full last page is not a cut list.

PATCH: additions and repairs, before 1.0.0.
