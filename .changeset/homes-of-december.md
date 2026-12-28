---
"@procedures/algebra": patch
"@procedures/collections": patch
"@procedures/collections-graph": patch
"@procedures/sqlite": patch
"@procedures/pages": patch
"@procedures/generators": patch
"@procedures/dag": patch
"@procedures/collections-summary-tree": patch
"@procedures/collections-testing": patch
"@procedures/geo": patch
"@procedures/rational": patch
---

New versions of the home packages give new procedures: the due, the first and the last fire time of a schedule (`algebra.cron.dueFire`, `firstFire`, `lastFire`), the cycles of a directed graph (`collections.graph.directedCycles`, `cycleThrough`), the unique keys of a list (`collections.uniqueKeys`), and the facts, the check and the copy of the databases of a folder (`sqlite.databaseFacts`, `checkDatabases`, `copyDatabases`, `databaseNames`). The charts of `@procedures/pages` accept the field kind `json` and the field role `content` of splay.
