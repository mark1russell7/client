---
"@procedures/client": patch
---

The new function `workspaceInput` marks a zod input field as the name of a workspace, with the access `read` or `write`. The JSON Schema of the field and the manifest then have the keyword `x-workspace`. A workflow check reads this keyword and compares each workspace input with the grants. The change adds exports and changes no export, so it is a PATCH.
