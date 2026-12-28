---
---

`@procedures/people` has three new procedures: `people.projects.move`, `people.projects.move-member` and `people.projects.preview-move`. The answer of a move has the call that takes it back.

- `people.workspaces.share` takes a `view` of a table: its columns, a filter of its rows, or the two. Such a grant does not open the whole table.
- New functions of the entry `./workspaces`: `viewGrantsTo`, `wholeRecords`, `planJoinNest` and `adminsOf`.
- A decision can name the grant and the agent of an act (`under`, `before`), and a change can name the change that it reverts (`reverts`).

The list of packages is empty, because npm does not have `@procedures/people` yet. The new parts are optional, so each earlier call works as before.
