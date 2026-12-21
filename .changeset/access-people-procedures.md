---
"@procedures/access": patch
---

The changes of members and grants as typed records and as procedures.

- The entry `@procedures/access/workspaces` gets `checkChange`, `applyChange`, `explainRight`, `peopleView` and `changeEvent`.
- The guard needs `admin` for a member and `share` for a grant. It refuses a raise of the own role and a change with no passkey step-up of an owner.
- The guard refuses a change that gives the model a new problem. Thus no change removes the last owner of a workspace.
- The root entry gets `peopleProcedures`, the procedures `access.people.*` of a store that the host gives, and `createPeopleModule`, their module.
- The procedure `explain` refuses a workspace that the caller does not read.
- Each change is a span, a count, a duration and an event with its `traceparent`. A refusal is a log record.

A patch: the rule for 0.x gives a PATCH for a new feature.
