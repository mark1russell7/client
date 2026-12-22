---
"@procedures/datastore": patch
---

The entry `@procedures/datastore/graph`: an adapter that keeps the tables of a catalog as a graph.

- A table is a label, and a row is a node. A link is an edge, and the edge has the data of the link as its properties.
- `sqliteGraph` keeps the nodes and the edges in one SQLite file. No graph server is necessary.
- The method `path` of the adapter follows links many steps, with a recursive `WITH`. A step can repeat a link of a table to itself.
- `GraphStore` is the interface of a store, so a program can give a different one.
- The contract tests pass on `sqliteGraph`. A path of five steps gives the same rows as seven joins on the SQLite adapter.

A patch: the rule for 0.x gives a PATCH for a new feature.
