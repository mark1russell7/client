---
"@procedures/datastore": minor
---

The package uses `@mark1russell7/coeval` 0.43. A view reads its complete query, and an inner query gets all its rows.

- The check C9 and the readers of a record now see the queries of `sets` in a view. Before, a view could read a dropped column there with no problem, and a hidden column there did not hide the view.
- **Breaking for one stored form:** a catalog with a live view that reads a dropped column or table in `sets` does not open (`BAD_CATALOG`). Before the update, change or drop that view with the old version. The function `checkCatalog` of the new version finds each such view.
- The language has new parts: `with`, `windows`, `unwind`, and a query in the place of a table or in `$in` and `$nin`. The core evaluates them for each store, and a store gets no query with such a part.
- A view with one of these parts does not pass the check C9, because the package cannot read the ids in it. The problem names the part.
- The core does not read fewer rows for a query with an inner query. The inner query can need the rows that the outer filter drops.
- A formula of each depth has an answer. Before, a formula with thousands of levels stopped with a `RangeError`.
- The function `decide` of coeval 0.43 takes the head as `{ version, doc }`, and a proposal has a `base`. The README shows the new form.
- The entries `./catalog` and `./define` use `readsOfQuery` and `readsOfProgram` of coeval, and the package has no second reader. The cost is 170 bytes on `./catalog` and 110 bytes on `./define`, minified.
- The SQL text of `$in` is an `IN`, and the SQL text of a comparison has no `COALESCE`. Below a `$not` or a `$nor`, the text stays as it was. The rows are the same, and a store can find them in an index.
