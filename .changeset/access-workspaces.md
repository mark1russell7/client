---
"@procedures/access": patch
---

The new entry `@procedures/access/workspaces` puts the model of workspaces on the engine. Each workspace is a scope with an access list. The checks tell who reads a record, who writes it, and how data moves between workspaces. The change adds an entry and changes no export, so it is a PATCH.
