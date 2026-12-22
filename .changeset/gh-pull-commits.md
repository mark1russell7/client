---
"@procedures/gh": patch
---

The commits of a pull request:

- The new procedure `gh.pr.commits` gives the newest commits of a pull request, each with its count of parents, its committer time and its author.
- The entry `@procedures/gh/states` gets `pullCommitsQuery` and `pullCommitsOf`, a pure query builder and its reader. One query reads up to 50 pull requests. `readPullCommits` does the two steps with the transport of the caller.
- `newestCommit` gives the commit with the latest committer time. With `merges: false`, a merge commit does not count.

A patch, as the rule for 0.x gives for a new feature.
