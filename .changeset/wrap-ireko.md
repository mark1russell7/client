---
"@procedures/ireko": patch
---

A new wrap made from the types of its home: `@procedures/ireko` has the functions of `ireko`. A caller gives a graph as data and gets a box for each node and a route for each edge. The entries `./render`, `./svg`, `./text`, `./shapes` and `./strategies/force` have their procedures too.

One procedure is written by hand: `ireko.strategies.layout` gives the layout with an engine that also has the strategy `force`, because the home gives an engine as an object with methods.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
