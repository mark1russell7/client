---
"@procedures/fs": patch
---

`fs.glob` works on each version of Node.js that the package promises (`>=22`).

- Before, each call with no `dot: true` failed on Node.js 22.0 to 22.13 and 23.0 to 23.6 with `ERR_INVALID_ARG_TYPE`. Its `glob()` takes no list of patterns to exclude. On these versions, `fs.glob` now uses the walk of `@mark1russell7/files`.
- With a root, each search failed on Node.js 22.0 to 22.4, which have no `posix.matchesGlob()`. The search now uses the matcher of `@mark1russell7/files` there.
- A later version of Node.js gives the same matches as before.

PATCH: a repair, with no change of the API.
