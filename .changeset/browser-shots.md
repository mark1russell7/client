---
"@procedures/browser": patch
---

`takeShots(plan, options)` takes the screenshots of many pages of one site, in one browser of Playwright, and `findEdge(options)` finds Microsoft Edge only.

A shot that fails keeps its old file. The result has each failure with its cause, and the plan is one span with one child for each shot.
