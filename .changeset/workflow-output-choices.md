---
"@procedures/workflow": patch
---

`workflow.outputChoices` is a new procedure. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes.
