---
"@procedures/access": minor
"@procedures/people": patch
"@procedures/apps": patch
---

Small repairs of the access lists, the workspaces and the procedures `access.people.*`.

Behavior that a caller can see:

- `subjectOf` gives an anonymous subject for a principal with no id. It drops an email that the provider did not verify, and a group with no name.
- `asAccessList` gives an empty list for a damaged value, so the scope takes no rights of its parent. The new `accessListProblems` names each part that `asAccessList` drops.
- An admin who is not an owner gets the refusal code `owner` with the wire code FORBIDDEN. Before, the code was `step-up`.
- `modelProblems` also examines the form of the model, the record grants, the patterns of the label rules and the id `all`.
- `access.people.list` and `access.people.explain` refuse a stored model with a problem. A caller gets only the problem lines that the caller can read.
- The procedures with a model as input have limits for each list. `access.flow.check` refuses a workspace that is not in the model.
- `pipelinePlan` gives `parents` for old joins, so a good model stays good.

New options and functions:

- The change `owner.handover` and the procedure `access.people.owner.handover` give the place of an owner to another person in one step.
- The change procedures have the input `require`. With `false`, a refusal is a value and not an error.
- `onEvaluateError` of a policy gets each error of a condition. `listsMaxAge` keeps the access lists of one call for a time.
- `readableSource` refuses a grant from a workspace that the actor does not read.
- `soundModel` checks a model and freezes it. `identityKey`, `newReaders`, `ownersOf` and `recordGrantProblems` are public.

`@procedures/people` uses the checks of `@procedures/access` for the record grants.

`@procedures/apps` tells that a right of the families `access` and `events` is not open to an app. Before, the text told that they have no procedure.

What to change in your code:

- Do you read the refusal code `step-up` to find an admin who is not an owner? Read the code `owner`.
- Do you save a model that `modelProblems` did not examine? Correct each line that `modelProblems` gives, because `access.people.list` and `access.people.explain` refuse the model.
- Do you give a damaged value to `asAccessList`? It now closes the scope. Use `accessListProblems` to find the damage.

MINOR: before 1.0.0, a change of a behavior that a caller can read raises the minor number.
