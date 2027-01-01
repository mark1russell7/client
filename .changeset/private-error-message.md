---
"@procedures/client": patch
"@procedures/peer": patch
"@procedures/mcp-server": patch
---

An error can have a private message. `withPrivateMessage(error)` marks an error whose message holds data of the caller. The caller gets the message, and each span and each log record gets the code of the error. The mark goes over HTTP, WebSocket, MCP and the local face, so the telemetry of a remote caller has no message too. `hasPrivateMessage(error)` reads the mark.
