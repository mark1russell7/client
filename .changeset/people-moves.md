---
---

`@procedures/people` has four new procedures: `people.projects.move`, `people.projects.move-member`, `people.projects.preview-move` and `people.workspaces.nest`. The answer of a move has the call that takes it back, when the rules let the caller make that call.

- `people.workspaces.nest` puts a workspace in another workspace, or takes it out. An owner of each side approves the change.
- `people.workspaces.share` takes a `view` of a table: its columns, a filter of its rows, or the two. Such a grant does not open the whole table, and it does not count as a share of the whole record.
- `people.workspaces.propose` takes `reverts`: the change that the new change takes back.
- New functions of the entry `./workspaces`: `viewGrantsTo`, `wholeRecords`, `planJoinNest` and `adminsOf`.
- A decision can name the grant and the agent of an act (`under`), the state before a change of a member (`before`) and the approvals of a nest.

The list of packages is empty, because npm does not have `@procedures/people` yet. The new parts are optional, so each earlier call works as before.
