---
"@procedures/client": patch
"@procedures/mcp-server": patch
"@procedures/mcp": patch
---

A tool that streams always gives an answer.

- The time limit of `streamLimits` now holds while the stream is silent, and while a progress message waits. The tool gives the items that it has, and the signal of the procedure aborts. Before, the call stayed open until the next item.
- A stream that its reader stops at a limit ends with no error. So the span and the counts of the call show a success. `@procedures/client` knows such an abort by the name `ReaderStop` of its reason. Each other abort stays an error, and a nested stream always gets the error.
- The tool of a procedure that streams has no `outputSchema`. Before, an SDK client refused each result of such a tool, because the result had no structured content.
- A procedure can give a stream that it does not declare. Then the tool gives the items with `isError`, and a text that names the missing `stream` in the metadata.

PATCH: repairs, and no change of the API.
