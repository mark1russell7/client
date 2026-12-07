---
"@procedures/access": patch
---

The add-on `@procedures/access/workspaces` has the join tree: sub-workspaces and one canonical join for each set of sides.

- A workspace can name a `parent`. The parent gives no right: a child reaches another workspace only through its own grants.
- `joinScope` gives the read set and the write set of a workspace from its grants. `joinSides` and `isJoin` give the sides and tell if a workspace is a join.
- `joinTree` gives each join, each parent and each child, with the canonical join of each set of sides and a flag for a full join.
- `modelProblems` adds `joinProblems`. It refuses a parent that is not a workspace and a loop of parents.
  It refuses a child grant that is wider than the scope of the parent, and a second top-level join of the same sides.
- `joinNotes` tells about a canonical join that does not read and write each side. A note is not a problem, so a model with one directional join and no parent stays valid.
