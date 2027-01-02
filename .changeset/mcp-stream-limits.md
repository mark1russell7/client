---
"@procedures/mcp-server": patch
"@procedures/mcp": patch
---

A tool that streams always gives an answer.

- The time limit of `streamLimits` now holds while the stream is silent. The tool gives the items that it has, and the signal of the procedure aborts. Before, the call stayed open until the next item.
- The tool of a procedure that streams has no `outputSchema`. Before, an SDK client refused each result of such a tool, because the result had no structured content.

PATCH: two repairs, and no change of the API.
