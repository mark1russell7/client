---
"@procedures/datastore": patch
---

The definition of a container of the shape `time` has the steps of its summaries.

- The new setting `summarySteps` has the seconds of each step, and the time that the source keeps its values. The rule S1 checks the order of the steps.
- `seriesDraft` and `importChanges` take the steps. A second import changes them, and the undo gives the old steps back.
- The table `catalog-containers` has the new column `summarySteps`.

A patch: a new optional setting and new types, before 1.0.0.
