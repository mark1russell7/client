---
"@procedures/shell": patch
"@procedures/git": patch
"@procedures/gh": patch
---

Tools that commit to a checkout, push and merge pull requests get their functions from the packages.

`@procedures/shell`: the new entry `./lock` has lock files with an owner record. A lock of a stopped owner goes away, and a wait has a time limit. The new procedure `shell.lock.read` tells if a lock is held.

`@procedures/git`: the new procedures are `git.objects.read` (many objects with one start of git), `git.mergeFile` (a merge of three texts), `git.sharedTree.check` (is a git command safe in a checkout that others use?) and `git.merge.probe` (the merge test of a pull request in a bare cache). The new entries are `./objects`, `./work-files`, `./network`, `./shared-tree` and `./merge-probe`.

`@procedures/gh`: the new procedure `gh.run.waiting` gives the runs of a workflow that a merge can cancel. The new entries are `./release-runs`, `./read-fault` and `./calls`.

Waits, merges and calls have spans, metrics and log records with the API of OpenTelemetry. A patch, as the rule for 0.x gives for a new feature.
