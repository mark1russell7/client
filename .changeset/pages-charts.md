---
"@procedures/pages": patch
"@procedures/apps": patch
---

Two procedures for chart documents: `charts.check` and `charts.propose`.

- `charts.check` gives the result of `checkChart` of `@mark1russell7/splay/chart`: the chart, or the path of its first bad field. With a catalog of the host, it also checks the viewer and its options.
- `charts.propose` gives the result of `proposeCharts`: the charts that fit the fields of a source, the best first.
- Each call has a span, a point of `procedures.pages.duration` and a log record for a failure.
- In `@procedures/apps`, the two procedures need the right `pages.read`.

A patch: the rule for 0.x gives a PATCH for a new feature.
