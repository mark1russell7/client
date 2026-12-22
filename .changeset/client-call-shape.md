---
"@procedures/client": patch
---

`callShape(edge, policy)` picks the trace shape of a call edge: `parent`, `link` or `junction`. The policy is JSON data, and `DEFAULT_CALL_SHAPE_POLICY` is the default. A workspace crossing, a durable wait and a fan-out of 32 or more give a junction. Detached work gives a link. The calls of the client do not change.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
