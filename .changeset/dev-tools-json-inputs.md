---
"@procedures/mcp-dev-tools": patch
---

The tools `json.validate`, `json.query`, `json.patch` and `yaml.parse` have the new optional input `maxSteps`, and `json.validate` has the new optional input `schemas`. A call with no such input uses the default limits of `@procedures/json`.
