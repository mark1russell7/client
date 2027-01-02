---
"@procedures/mcp-server": patch
---

The MCP server gives the correct result in more cases, and a wrong setting is an error in place of a silent default:

- **HTTP endpoint:** another method gets 405 with `Allow`. A GET or a DELETE without a session id gets 400. A page of a named origin can read the answers and the session id (CORS). A session with a request in progress is not closed for a new one.
- **Host:** each `console` method that writes to stdout goes to stderr over stdio. A start that fails closes the faces that started. `stop()` under `run()` starts the staged stop of the service. `strictCalls: undefined` keeps the strict calls.
- **Results:** a stream shows its last items, at most `streamLimits.bytes` of text (new, 4 MiB by default). A `bigint` is its decimal text.
- **Tasks:** a task that the store refuses removes no completed result. The results have at most `maxStoredBytes` of JSON (new, 256 MiB by default). Only the `ttl` of a client has the limits of 1 second and 1 day.
- **Untrusted text:** the envelopes cover the objects of classes, `toJSON`, the items of a list and each spelling of the tag. A wrong tag is an error at the start.
- **Bundles:** one search reads each form of an `exports` map, and `./register` comes before `./register.js`. A `mcpNamespaces` or `mcpExclude` that is not a list of texts is an error. An excluded key that hides nothing gives a warning.
- **`procedures-mcp`:** a wrong `MCP_TOOL_TIMEOUT_MS` stops the start, and an empty value is the default. A bundle that does not load in 30 seconds is an error with its name. The help shows the values and the defaults.
- **`mcp.serve` and `mcp.list-tools`:** the two have output schemas. The warning of `mcp.serve` names each namespace with no procedure. The entry `./module` loads no MCP transport.
- **Metrics (new):** the package counts the sessions that ended, the refusals and the tasks of the stores. The README has their names.
- **Deprecated until 0.79.0:** `exposeRule()` (use `surfaceRule()` of `@procedures/client`), `createSseTransport()` and the SSE options (use `transport: "http"`), and the token options and `mount` of the endpoint.

PATCH: before 1.0.0, a fix or a backward-compatible feature raises PATCH.
