---
"@procedures/npm": patch
---

`@procedures/npm` reads the security advisories of npm packages from OSV.

- The procedure `npm.advisories` gives the ids of the advisories of each package, over all pages of the answer.
- The new entry `@procedures/npm/osv` has the parts as plain functions. `osvBatchRequest` makes the request of a batch, and `osvBatch` reads its answer. `readOsvAdvisories` reads all batches with the fetch of the caller.
- A read that is not complete gives an error, and no shorter list.

PATCH: before 1.0.0, a new feature raises PATCH. No export changes.
