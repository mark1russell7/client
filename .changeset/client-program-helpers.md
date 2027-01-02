---
"@procedures/client": patch
---

The entry `.` and the entry `./browser` export the rules that a compiler of programs needs: `getPath`, `isOutputRef`, `conditionTruth`, `listItems` and `unknownNameError`. The interpreter uses the same functions, and its behavior does not change.

PATCH: new exports, before 1.0.0.
