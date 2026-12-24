---
"@procedures/access": patch
"@procedures/apps": patch
"@procedures/client": patch
"@procedures/collections": patch
"@procedures/collections-graph": patch
"@procedures/collections-summary-tree": patch
"@procedures/dag": patch
"@procedures/eventlog": patch
"@procedures/fs": patch
"@procedures/lib": patch
"@procedures/media": patch
"@procedures/mongo": patch
"@procedures/people": patch
---

The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.

- `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
- `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
- `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
- `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.

This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
