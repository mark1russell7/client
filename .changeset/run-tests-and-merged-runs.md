---
"@procedures/gh": patch
---

Two new procedures. `gh.run.tests` gives the time of each test file of a workflow run, from the logs of its jobs, so a tool can split the files over the jobs by time. `gh.run.merged` lists the open runs that test a commit of a merged pull request. The new entry `@procedures/gh/test-log` has the reader of the file lines as pure functions.
