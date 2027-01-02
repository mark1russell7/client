---
"@procedures/http": patch
---

An HTTP call always ends, and its errors show no secret of a URL.

- A server that answers `101 Switching Protocols`, or that closes the connection with no response, now gives the error `CONNECTION`. Before, the call waited for ever, also after `timeoutMs` and after an abort. The policy proxy answers such a request with 502.
- A call with a signal that aborted before the call starts no check of the host. Before, a refused host or a name with no address gave a promise with no handler, and Node.js stopped the process.
- The messages of `BAD_URL`, `REDIRECT` and `FORBIDDEN` show the protocol, the host and the path of a URL. They do not show the user name, the password, the query or the fragment.
- The default policy refuses `168.63.129.16`, the metadata and agent address of Azure. The `allow` list of a host can name it.
- `http.sse` and `http.ndjson` read the start of the body of an error status for at most one second. Then they fail with `HTTP_STATUS`. A time limit that passes during that read gives `HTTP_STATUS`, not `TIMEOUT`.

PATCH: repairs, with no change of a type or an export.
