---
"@procedures/access": minor
---

The entry `./workspaces` has custom roles. A model can have `memberRoles`. Each role is a name for a set of rights, in one workspace or in each workspace. A role can include other roles. The roles `owner`, `member` and `reader` are built in, and they keep their rights. A model with no `memberRoles` gives the same decisions as before.

`modelProblems` refuses an unknown right and a loop of inclusions. It also refuses a member whose role does not apply in the workspace. The new functions are `rolesOf`, `roleApplies`, `roleRights`, `roleGives` and `roleProblems`. The new constant is `DEFAULT_ROLES`, and the new types are `Role` and `BuiltInRole`.

Only a member with the role `owner` can change members and grants. A custom role with `admin` or `share` cannot confirm a change, so it cannot make an owner. In `peopleView`, `canAdmin` and `canShare` are true only for an owner. `explainRight` and `recordLists` use the rights of custom roles.

A MINOR, as the rule for 0.x gives for a breaking change. The type `MemberRole` is the id of any role, and not only one of the three built-in names. Code that reads `ROLE_RIGHTS` with a `MemberRole` as its key must use `roleRights`.
