---
"@procedures/mcp-server": patch
---

The tasks of a closed session leave the task store. An ended task leaves at once, and a task whose work runs leaves when its work ends. Before, each of them stayed for its `ttl`, so many short sessions filled the store and a new client got `TASKS_FULL`.

PATCH: a repair, and no change of the API.
