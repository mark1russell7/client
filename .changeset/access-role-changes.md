---
"@procedures/access": patch
---

A person who owns a workspace can define a role as a set of rights, change it and remove it. The guard has two new kinds of change, `role.set` and `role.remove`, and the people procedures have `role.set` and `role.remove`. The change needs `admin` and a passkey step-up in each workspace where the role applies. A person cannot define a role that gives their own role a new right, and a role that a member has does not go away. `changeWorkspaces` gives the workspaces of a change, and the event of a role change holds them. A patch, as the rule for 0.x gives for a new feature.
