---
"@procedures/access": patch
"@procedures/people": patch
---

One engine decides the rights of an archived workspace, and the diff shows record grants.

- A workspace model can have `archived: { by, at }`. Nobody can write in an archived workspace, also not its owner. `canAccess` and `explainRight` give the archive as the reason. Each read stays.
- An access list has the new optional field `without`: the rights that the list gives to nobody.
- `decisionsOf`, `decisionCount` and the procedure `access.model.diff` read the active record grants. A record grant that adds a right is now a line of the diff, also when the grant has a view.
- `recordLists` does not open the whole record for a grant that has a view.
- The model procedures keep the fields that the package does not know. Before, `plan` removed them from the model.
- `decisionCount` is an upper bound of the number of decisions when the model has record grants.
- The example of the README also tests `$$prev`, so a user cannot take the document of another user.
- `@procedures/people` uses the rights, flow and archive functions of `@procedures/access`, and has no second copy. Its function `wholeRecords` is deprecated: `recordLists` of `@procedures/access` skips a grant with a view.

PATCH: repairs and new optional fields, before 1.0.0.
