---
"@procedures/access": patch
"@procedures/apps": patch
---

Add the procedure `apps.checkInstructions` and its function `instructionsProblem`: the check of a text of instructions that has no manifest. It has the rule of the field `instructions` of `app/1`, and gives the problem in words. The family `apps` of `@procedures/access` has the new procedure as a read.
