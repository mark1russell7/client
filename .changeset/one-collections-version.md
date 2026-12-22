---
"@procedures/client": patch
"@procedures/collections": patch
"@procedures/dag": patch
"@procedures/fs": patch
"@procedures/mongo": patch
---

Four packages take `@mark1russell7/collections` `^0.12.6`, the range of the other packages: `@procedures/client` and `@procedures/mongo` (before: `^0.10.0`), `@procedures/fs` (before: `^0.11.1`) and `@procedures/dag` (before: `^0.11.3`). An install of these packages thus has one version of the library from them. The timer of a cache with a time to live does not keep a Node.js process alive (0.11.6), and the error of an event listener is a log record of OpenTelemetry (0.12.6).

The manifest of `@procedures/dag` comes from 0.12.6. Its procedures and their schemas are equal. The README of `@procedures/collections` tells why storage, overlay and undo stay in that package.

PATCH: a dependency update with no change of the API of these packages.
