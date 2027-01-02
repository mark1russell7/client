---
"@procedures/access": minor
"@procedures/people": patch
---

A member change has one effect, and it can give each role of the model.

- `access.people.member.set` takes the id of a role of the model, not only a built-in role.
- The removal of a member clears the priority of the workspace and the home of the person. Before, the guard refused such a removal.
- A new role with no right to write clears the home. The decision and the event name the cleared fields in `cleared`, and `changeClears` gives them.
- **Breaking:** a `ChangeDecision` with `ok: true` has the new field `cleared`. Add it to a decision that your code makes.
- `@procedures/people` applies an approved member change with `applyChange` of `@procedures/access`. Its event has the change of rights in `rights`.

MINOR of `@procedures/access`: a breaking change of a type before 1.0.0. PATCH of `@procedures/people`: a repair and a compatible addition before 1.0.0.
