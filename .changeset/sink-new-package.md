---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
"@procedures/mcp-dev-tools": patch
---

The new package @procedures/sink gives the HTTP queries of the OTLP sink as five procedures: sink.slowest, sink.errors, sink.services, sink.trace and sink.stats. Each one reads the network and changes nothing.

bundle-mcp adds the namespace sink to the tools of the MCP server, and mcp-dev-tools records the five tools in its snapshots.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The change adds tools and removes nothing.
