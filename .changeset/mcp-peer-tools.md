---
"@procedures/mcp-dev-tools": patch
"@procedures/mark": patch
---

`MCP_PEERS` and `mark mcp --peers` take a JSON array of peers. Each entry has `name`, `source` and an optional `tools` list of patterns.

- Only the procedures of the peer that match a pattern go into the registry of the server. Thus no tool and no `call_tool` reaches the other procedures, for example the store of a site.
- `host.peers` gives the count of the hidden procedures of each peer in `hidden`.
- When the patterns match no procedure of the manifest, the peer gives no tools, and its state tells why.
- The text form `name=source` does not change.

A patch: the rule for 0.x gives a PATCH for a new feature.
