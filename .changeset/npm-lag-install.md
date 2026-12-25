---
"@procedures/npm": patch
---

The new entry `@procedures/npm/lag` tells how far the dependencies of repositories are behind: the direct dependencies of a pnpm lockfile, the gap and the days of each one, and the counts by repository and by package. The new entry `@procedures/npm/install` starts a pnpm install one more time after the failure "concurrent package import did not settle". `@procedures/npm/measures` gets `isPlaceholderVersion` and `releasedLatest`.
