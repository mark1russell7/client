---
"@procedures/client": patch
"@procedures/peer": patch
"@procedures/mark": patch
"@procedures/sqlite": patch
"@procedures/collections-summary-tree": patch
---

An HTTP call and a command of `mark` keep handles until their end.

- The HTTP face gives each call a handle scope, also each call of a batch. A `client.chain` can open a database, use it and close it in one call. The end of the call closes each object that is still open, before the answer or at the end of the stream. Before, a procedure with handles got `NOT_ACCEPTABLE` over HTTP. The option `handles: false` of `procedureHandler` and `HttpServerTransport` keeps that behavior.
- `localFace()` gives the same scope to each call, so the cold mode of `mark` has it. A program of `mark --json` has one scope.
- `client.exec()` and `client.execStream()` have the option `handles`: the scope of each local call of the program.
- `handleInCallScope()` is new: it handles one request with a handle scope of its own. `HandleScope` has the option `lifetime`, for the text of the error of a handle that is not open.
