---
"@procedures/datastore": patch
"@procedures/apps": patch
---

A planner splits a `query/1` document between a store adapter and the core of the datastore.

- The store does the first steps of a query, while each one has the level `store`. Before, the store did the whole query or nothing.
- The core does each later step over the rows of the store, on 10,000 rows at most.
- A step with the level `none` refuses the query before a read, with the name of its capability.
- `Datastore.explain`, `explainQuery` and the procedure `datastore.explain` give the program that does each step.
- `StorePlan` has the optional field `maxRows`: the most rows that the core takes.
- A store can now get a query with only the first steps of the query of a person. It is a good `query/1` document.
- The right `tables.read` of an app permits `datastore.explain`.

A patch: the rule for 0.x gives a PATCH for a new feature.
