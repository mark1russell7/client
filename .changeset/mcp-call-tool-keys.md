---
"@procedures/mcp-server": patch
---

The `call_tool` of the search listing refuses a key that it does not know.

- Before, a call with a wrong key, for example `arguments` and not `input`, started the tool with an empty input.
- The error names the key and the keys that the tool knows.

PATCH: a repair, before 1.0.0.
