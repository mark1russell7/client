---
"@procedures/pages": patch
---

A draw reads only the procedures that its caller can call.

- `pages.draw` applies the expose rule of the server to each source of the kind `procedure`, before the cache. A closed procedure gives the failure `REFUSED`, and its block shows the reason with no rows.
- `pages.read` withholds the same bindings and actions. `components.draw` gives a problem at `/binding/source/name`.
- The span of `pages.draw` has the count of the refused reads in `procedures.pages.refused`.

Before this change, a source with `cached: true` and an adapter of `components.draw` did not go through the rule.

A patch: a server with no expose rule keeps its behavior.
