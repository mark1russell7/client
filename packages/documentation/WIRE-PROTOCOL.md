# Wire protocol v1

This document specifies the bytes between a client and a server of `@procedures/client`: the HTTP format and the WebSocket format. The version is 1 (roadmap R25). The golden tests in `packages/client/test/wire/` pin the format: a change to a frame fails them.

## Compatibility

- A change after v1 adds only an optional field, a new frame type that an older side can ignore, or a new error code. The `seq` of the stream frames is such a field (refer to "The sequence numbers of a stream").
- The keep-alive line of an NDJSON stream is such a change too. Each reader of v1 skipped a blank line before it (refer to "The keep-alive of an NDJSON stream").
- Each other change makes v2. A side that gets a newer version refuses it with the error code `PROTOCOL_VERSION`.
- A side that sends no version is older than v1. Its formats are the formats of v1, so the other side accepts it.
- The procedure has no version. `Method.version` is deprecated, and the server ignores it. A procedure that changes in a way that is not compatible gets a new path.

## The call

A call names a procedure with a method: `{ "service": "docker.compose", "operation": "up" }`. The last segment of the path is the operation. The other segments, joined with dots, are the service.

- A path has one segment or more (CLI-28). Each face calls a path of each length.
- A path of one segment has the empty service: `["morning"]` is `{ "service": "", "operation": "morning" }`.
- Before the join, each segment encodes `%` as `%25` and `.` as `%2E` (`encodeSegment()` in `pathToMethod()`, CLI-75, from 0.34.0). Thus a segment with a dot or a `%` comes back unchanged. Example: `["collections", "cc.dotted", "set"]` is `{ "service": "collections.cc%2Edotted", "operation": "set" }`.
- An `/rpc` URL encodes such a segment two times, because the URL encodes the `%` of `%2E` again: `/rpc/collections.cc%252Edotted/set`. A URL with one encoding gets `NOT_FOUND`. Refer to "URL Strategies" in [ADAPTERS.md](../client/docs/ADAPTERS.md#url-strategies).
- A method with an empty segment names no procedure and gets `NOT_FOUND`. Examples are a `..` segment and a stray dot (`notes.`). Thus `/api/notes/..` does not reach the procedure `notes`.

The metadata of a call is a JSON object. These keys have a meaning in the protocol:

| Key | Direction | Meaning |
|---|---|---|
| `procedure-timeout` | request | The remaining time of the caller, in milliseconds. The server uses it only to make its deadline earlier. |
| `procedure-narrowing` | request | A narrower capability that the call asks for, as a JSON object. The server uses it only to make the capability narrower. Refer to "The narrowing key". |
| `idempotency-key` | request | The key of a call. Each try of one call sends the same key. The server runs a keyed call to a procedure that is not idempotent one time. Two principals with the same key do not share a result. |
| `traceparent` | request | The W3C trace context of the caller. The server continues that trace. |
| `tracestate` | request | The vendor data of the trace context, with an SDK of OpenTelemetry. |
| `baggage` | request | The W3C baggage of the caller, with an SDK of OpenTelemetry. The server reads it only from a trusted caller. |
| `reason` | response | The reason of a `FORBIDDEN` error, or the cause of a `RATE_LIMITED` error. Refer to "The reasons of FORBIDDEN" and "The limits of the calls". |
| `retry-after` | response | The time that a client waits before a retry, in milliseconds. |
| `stream` | response | The value `unbounded`: the stream can run without an end. The HTTP client also sets this key on each item of an NDJSON stream, with the value `true`. |

A key that starts with `__` stays in the process of the caller. A transport does not send it.

## The narrowing key

A call can ask for a narrower capability than its principal holds (CLI-30). A narrower capability is always safe, for the same reason as the deadline. Thus each face carries the narrowing key `procedure-narrowing`.

### The value

The value is a `CapabilityRequest` as a JSON object. Each field is optional.

| Field | Value | Meaning |
|---|---|---|
| `clearance` | A value of the clearance order of the server | The highest clearance of the call. |
| `effects` | An object with `reads`, `writes` and `destructive` | The permitted effects. `reads` and `writes` are `"any"` or a list of resource names. `destructive: false` refuses a destructive procedure. |
| `timeoutMs` | A count of milliseconds, zero or more | The longest time of the call, from the start of the call. |

For example, `{"clearance":"shared","effects":{"writes":[]}}` asks for the clearance `shared` and for no changes. A list of such objects is also a valid value: each item is one source.

### The sources on each face

A request can have more than one source of narrowing. For example, a gateway sets the header, and the client sets the key of `X-Metadata`. No source replaces another source: the server applies each one.

| Face | Sources |
|---|---|
| HTTP | Each line of the header `Procedure-Narrowing`, with the JSON of the value, raw or URI-encoded. The key `procedure-narrowing` of `X-Metadata`. A query parameter with the name `procedure-narrowing`. |
| WebSocket | The key `procedure-narrowing` of the `metadata` of a `request` frame. |
| MCP | The key `procedure-narrowing` of the `_meta` of a `tools/call` request, and the header `Procedure-Narrowing` of a call over Streamable HTTP. |
| The process | The key `procedure-narrowing` of the metadata of a call: `ProcedureServer.handle()`, `LocalTransport`, `invokeProcedure()`, and `Client.exec()` with the option `metadata`. The option `narrow` of `invokeProcedure()` is one more source. |
| Each face | The narrowing that the request hook `principalOf` gives. |

- A WebSocket connection has no narrowing key of its own. The request hook `principalOf` reads the upgrade, and its narrowing applies to each call of the connection.
- The default CORS headers of `procedureHandler` and `HttpServerTransport` include `Procedure-Narrowing`, so a browser on a permitted origin can send it.

### The rules of the server

1. The server calculates the capability of the call from its own authentication. Then the invocation of the call applies each source.
2. The clearance is the meet of the clearance order. The effects are the intersection. The deadline is the earliest deadline.
3. Thus each source can only make the capability narrower. The result is the same for each sequence of the sources.
4. One place applies the sources: `invokeProcedure()`, for the call of a host. Thus each face and each call in the process obey the same rules.
5. A valid part that asks for more than the call holds has no effect, because the meet removes it. On a ladder, the call keeps its clearance.
6. A part that is not valid refuses the call. The server does not know what such a source asks for, so it does not ignore the part. Thus a typo of a gateway does not leave the call with a wider capability.
7. A part that is not well formed gives `INVALID_REQUEST`. Examples are a text that is not JSON and a value that is not an object. An unknown field (for example `efects`) and a time that is not a number are such parts too.
8. A clearance outside the order (for example `pubic` on the ladder of an app) gives `FORBIDDEN` with the reason `clearance`. A server without a clearance order cannot meet two different clearances, so such a call gets the same refusal.
9. The server reports each part without effect, and each refusal, in debug. The option `debug` of `ProcedureServer` gets a report with the topic `narrowing`.
10. The key does not give a capability. It only removes a part of the capability that the server gives.
11. The key stays in the metadata of the call. Thus a nested call to a remote server sends it again, and that server narrows the call too.

### The audience of an app

The audience of an app is a value of its ladder `SCOPES`. A request can make the audience narrower, but not wider. The narrowing key replaces the audience header, and the request hook reads the audience cookie.

| The app | The procedures server |
|---|---|
| The ladder `SCOPES` | The option `clearanceOrder: ladder(SCOPES)`. |
| The audience of the server | The option `capability`, for example `{ clearance: "intimate" }`, or a function of the principal. |
| The header `x-app-audience: shared` | The header `Procedure-Narrowing: {"clearance":"shared"}`, or the key in the metadata of `HttpTransport`. |
| The cookie `app_audience=shared` of the guest switch | `principalOf` reads the cookie and gives `narrowing: { clearance: "shared" }`. |
| The narrower of the two carriers wins | The server applies the cookie of the hook and the key by the meet, in each sequence. |
| An unknown value has no effect | The ladder does not have the value, so the server refuses the call with `FORBIDDEN` (reason `clearance`). This rule is stricter than the app: a typo of a gateway does not leave the call wider. |
| Below `intimate`, only the declared reads start | This rule stays the policy of the app. An interceptor of the app narrows the effects below `intimate`. |

## HTTP

### The request

- The method is `POST`. The URL is `{base}/{service}/{operation}`, for example `/api/docker.compose/up`. This is the default addressing (refer to "The addressing of a request").
- A path of one segment has the URL `{base}/{operation}`, for example `/api/morning`.
- Each URL segment is URI-encoded. Thus a path segment does not make a URL separator, and a path gives one or two URL segments.
- The deprecated `Method.version` has the old form `{base}/{version}/{service}/{operation}`: only the version makes three URL segments, so the forms do not collide. A path of one segment has no version in the URL, because `{base}/{version}/{operation}` reads as a service and an operation. The server ignores the version.
- The body is the input of the procedure as JSON. Each JSON value is valid: an object, an array, a number, a string, `true`, `false` or `null`.
- `Content-Type: application/json`.
- `Accept: application/x-ndjson, application/json`. A client without NDJSON gets the last item of a stream as JSON.
- `Procedures-Protocol: 1`.
- `X-Metadata`: the metadata of the call as URI-encoded JSON. The limit is 8 KiB. `HttpTransport` refuses a longer value with the code `METADATA_TOO_LARGE`, and it does not send the request.
- `Authorization: Bearer <token>`, when the server has a token.
- `traceparent`, when the call has a trace.
- `Procedure-Narrowing`, when the call asks for a narrower capability (refer to "The narrowing key").
- An `OPTIONS` request gets the status 204 with no body, and no procedure starts for it. With CORS, the response also has the CORS headers. The Express shim `HttpServerTransport` without CORS gives an `OPTIONS` request to the procedures, as before.

### The credentials of a request

The server reads the credentials of each network request. They go to the request hook `principalOf` and to the token check, not into the metadata.

- The bearer token of the header `Authorization: Bearer <token>`. When the header starts with `Bearer ` and one space, the token is the rest of the header. The scheme can also have another case, for example `bearer` (RFC 7235). Then one or more spaces come before the token, and spaces or tabs can come after it.
- The cookies of the header `Cookie`, by name. The server decodes each URI-encoded value. When two cookies have the same name, the first one applies.
- Each header, by its lower-case name, the secret headers too.
- The first value of each query parameter.
- The secret headers stay out of the metadata: `Authorization`, `Proxy-Authorization`, `Cookie`, `X-Api-Key` and the names of the option `secretHeaders`.
- The secret query parameters stay out of the metadata too. For `procedureHandler`, the default of the option `secretQuery` is `["token"]`. For `HttpServerTransport`, the default is no parameter.
- The metadata key `auth` holds credentials, so a network request does not set it. Each network face drops it from the query, the headers, `X-Metadata` and the metadata of a WebSocket frame. A local face keeps it.
- The metadata key `connectionId` names the connection of a WebSocket call. Only the face sets it. Each network face drops it from a request.
- The request hook can give the bearer token from a cookie, a header or the query, for example `?token=<token>`. A WebSocket connection gives the credentials of its upgrade to each call, and its `?token=` query is a bearer token.
- A local face sets the local marker `LOCAL_CREDENTIALS` in place of credentials (CLI-1). The local faces are a direct `handle()` of the application, MCP over stdio and `PortTransport`. The request hook and the token check do not apply to a local request.
- The key of the marker is a symbol. JSON, a header, a cookie and a query cannot carry it. Thus a network request cannot claim to be local.
- A server with a token or a request hook refuses a request without credentials and without the marker. The error code is `UNAUTHORIZED` (CLI-1). The hook does not operate for it. Before, such a request passed as a request of this process.

### The addressing of a request

The server finds the method and the payload of a request with its addressing (CLI-31). The addressing is a hook of the request and its body. It gives `{ method, payload }`, or null when the request names no call. Null and an error of the hook give `INVALID_REQUEST`.

- `urlAddressing()` is the default. The URL gives the method, and the body is the payload. This is the format of `HttpTransport`.
- `bodyPathAddressing()` reads the path and the input from the body of a single endpoint: `POST {base}` with `{"path": ["notes", "list"], "input": {}}`.
- The path in the body is a list of segments, or a text with dots, for example `"notes.list"`. Each segment of a text decodes `%2E` and `%25`, as in a method (CLI-75). Without `input`, the payload is `{}`.
- With `bodyPathAddressing()`, the handler also takes the base path itself. The options `pathField` and `inputField` change the names of the fields.
- The addressing reads only the own fields of the body. A `__proto__` key gives no path.
- The option `addressing` of `procedureHandler` and of `HttpServerTransport` sets the hook. An application can give its own hook, for example the URL first and then the body.
- The other parts of a request do not change with the addressing: the headers, the metadata, the credentials and the narrowing key.

### The response

- Each response has the header `Procedures-Protocol: 1`.
- A value: the status 200, and the value as JSON. No value: the status 204, with no body.
- A stream with NDJSON: the status 200, `Content-Type: application/x-ndjson` and `Cache-Control: no-cache`. Each line is one JSON object or a keep-alive line (refer to "The lines of an NDJSON stream").
- An error: the HTTP status of its code (refer to "Error codes"), and the body `{"error": message, "code": code, "retryable": boolean}`. The body can also have `reason` and `retryAfterMs`. An error with a wait has the header `Retry-After` in seconds.
- A stream that can run without an end, for a client without NDJSON: the status 406 and the code `NOT_ACCEPTABLE`.
- A handle (`{"handle": id}`) is open only in its call. The server closes the object before it sends the value, or before the `done` line of a stream. A later call with the handle gets `VALIDATION_ERROR`. Each call of a batch has its own handles.
- A JSON body of 1 KiB or more goes compressed when the `Accept-Encoding` header of the request accepts `br` or `gzip`. The response then has `Content-Encoding`, the compressed length in `Content-Length`, and `Vary: Accept-Encoding`. The largest q value wins, and `br` wins a tie. A coding with `q=0` is refused. An NDJSON stream goes without compression, because each line must arrive at once. The option `compression` of `procedureHandler` changes these rules, and `false` turns them off.

### The lines of an NDJSON stream

Each line ends with LF. A frame line is one JSON object.

| Line | Fields | Meaning |
|---|---|---|
| `{"type":"item","seq":1,"payload":...}` | `seq`, `payload` | One item of the stream. |
| `{"type":"done","seq":...}` | `seq` | The end of the stream. |
| `{"type":"error","error":{"code":...,"message":...,"retryable":...}}` | `error` | The stream failed. This line has no `seq`. |
| A blank line | none | A keep-alive line. It is not a frame, and it has no `seq`. |

- The `seq` of the `item` and `done` lines follows the rules of the stream frames (refer to "The sequence numbers of a stream").
- The `done` line or the `error` line is the last line. A stream that ends without one of them is a broken stream. `HttpTransport` ends a broken stream with the code `STREAM_ENDED` and `retryable: true`.
- The flag `retryable` of the `error` line follows the rule of an in-band end (refer to "Error codes"). An error of a handler without a flag gets the flag of its code before the first `item` line (CLI-68). After an `item` line, it gets false (CLI-58).
- `writeNdjsonStream` of `@procedures/client/node` writes these lines for a `ServerResponse` of `node:http`.
- `procedureHandler` of `@procedures/client/node` serves the HTTP wire of this document on a `node:http` server, without a framework. It writes its streams with `writeNdjsonStream`.
- `HttpServerTransport` is an Express shim over `procedureHandler`, so the two faces write the same bytes.

### The keep-alive of an NDJSON stream

A proxy or a client often closes a connection that sends no bytes for a time, for example 60 or 300 seconds. A long procedure can be quiet for a longer time, so the server sends keep-alive lines.

- The server writes a blank line, one LF, after each quiet time: no line went out for that time. The default time is 15 seconds (`TIMER_DEFAULTS.httpServer.keepAliveMs`). The option `keepAlive` changes it, and `keepAlive: false` turns it off.
- Each line starts the quiet time again. The server writes no keep-alive line after the `done` line or the `error` line, after an abort, or after the connection closes.
- While the reader does not read and the send buffer is full, the server writes no keep-alive line.
- A keep-alive line has no `seq`. The reader skips it before the sequence check, so a keep-alive line shows no gap.
- A reader skips each blank line: an empty line, a line with only spaces, or a line with only CR.
- A keep-alive line is not the first item. The `timeout` of `HttpTransport` covers the time to the first item, so a keep-alive line does not stop that timeout.

The HTTP client gives each item of an NDJSON stream the metadata key `stream` with the value `true` (`STREAM_ITEM_METADATA_KEY`). The error item that ends the stream has it too. Thus the reader of an item knows that the item came from a stream, not from a JSON response. This key does not cross the wire, and the client removes a key with this name that the peer sent.

### A batch of calls

A client can send many calls in one request (CLI-32). The answer is one NDJSON stream. Each item of the stream is a frame that names its call. Only the HTTP face has batches. A WebSocket connection and a message port already send many calls at the same time, and each frame has the id of its call.

The request:

- `POST {base}`, with the header `Procedures-Batch: 1` and the other headers of "The request".
- A browser on another origin first sends a preflight request: `OPTIONS {base}`, with `Procedures-Batch` in `Access-Control-Request-Headers`. The server answers it with its CORS rule, and no procedure starts.
- The body is `{"calls": [{"id": "1", "path": "notes.list", "input": {}, "headers": {...}, "metadata": {...}}]}`.
- `id` is a text of 1 to 128 characters, unique in the batch. Each frame of the call names it.
- `path` is a text with dots or a list of segments, as in `bodyPathAddressing()`. Without `input`, the input is `{}`.
- `headers` are the headers of the call, for example `traceparent` or `Procedure-Narrowing`. They go over the headers of the request. A call cannot give a secret header (refer to "The credentials of a request"), a header of the request itself (`Host`, `Content-Type`, `Accept`, `Origin` and the others) or a `Sec-` header. The credentials of each call are the credentials of the request.
- `metadata` is the custom metadata of the call, as the `X-Metadata` header gives it. It goes over the `X-Metadata` of the request.

The answer:

- A server that takes the batch answers with the header `Procedures-Batch: 1`, the status 200 and `Content-Type: application/x-ndjson`.
- A body that is not a batch gets the status 400 and the code `INVALID_REQUEST`. A batch with more calls than `maxCalls` (default 64) gets the status 413 and the code `PAYLOAD_TOO_LARGE`. Then no call runs.
- Each call goes through `handle()` as a call of its own. Thus the request hook, the token check, the limits and the error policy apply to each call. One call that fails does not stop the others.
- At most `concurrency` calls (default 8) run at the same time. The next call starts when a call ends. A stream holds its place until it ends.
- The frames come in the order of their arrival, so the frames of the calls mix. The order of the frames of one call does not change.

| Frame (the `payload` of an `item` line) | Meaning |
|---|---|
| `{"call":"1","type":"response","payload":...}` | The value of the call. Without `payload`, the call has no value (as the status 204). |
| `{"call":"1","type":"item","seq":1,"payload":...}` | One item of the stream of the call. |
| `{"call":"1","type":"done","seq":...}` | The end of the stream of the call. |
| `{"call":"1","type":"error","error":{"code":...,"message":...,"retryable":...}}` | The error of the call. It can also have `reason`, `retryAfterMs`, `conflicts` and `privateMessage`. |

- The `seq` of a frame counts within its call, with the rules of "The sequence numbers of a stream". The `seq` of the outer lines counts the frames of the batch.
- Each call ends with one `response`, `done` or `error` frame. The outer `done` line comes after the last frame of the last call.
- An outer `error` line, or a stream that ends without an outer `done` line, ends each open call. `HttpTransport` gives such a call the error of the line or `STREAM_ENDED`, with the delivery `indeterminate`.
- When the reader stops, the server stops each call that runs.

The option `batch` of `procedureHandler` and of `HttpServerTransport` sets the limits: `{ maxCalls, concurrency }`. The default is on. `batch: false` turns batches off, and then the request goes to the procedures as one call.

`HttpTransport` sends batches with its option `batch` (default off):

- The `POST` calls that start in the same turn of the event loop go in one request. `batch: { window }` waits longer for more calls. `maxCalls` (default 32) sends a full batch at once.
- The calls of one batch have the same secret headers. Calls with other secret headers go in another batch. A batch of one call goes as one call, with the format of "The request".
- A server without batches answers without the header `Procedures-Batch` and with the status 400, 404, 405, 415 or 501. Then `HttpTransport` sends each call alone, and it does not send a batch to that server again.
- The `timeout` covers the time to the first frame of each call.
- An abort of a call that did not go out gives the delivery `not-sent`. An abort of a call in a batch gives `indeterminate`. When each call of a batch ended or stopped, the request stops.

## WebSocket

Each message is one JSON object, a frame. Each frame has an `id` and a `type`. The two sides send the same frames: the client sends calls to the server, and the server sends calls to the client (roadmap R24).

### The start of a connection

1. The client opens the connection. A browser gives the token in the query: `?token=<token>`.
2. The client sends `{"id":"hello","type":"hello","protocol":1}`.
3. The server answers `{"id":"hello","type":"hello","protocol":1,"maxPayload":1048576}`. The field `maxPayload` is the largest frame that the server reads, in bytes. The client refuses a larger call before it sends it, so the connection stays open.
4. A server that does not speak the version of the client sends an `error` frame with the code `PROTOCOL_VERSION`. Then it closes the connection with the code 1002.

### The frames of a call

| Type | From | Fields | Meaning |
|---|---|---|---|
| `request` | caller | `method`, `payload`, `metadata`, `credit` | A call. `credit` is the number of stream items that the caller has room for. |
| `response` | callee | `payload`, `metadata`, `status` | The value of the call. |
| `error` | callee | `status`, `error`, `metadata`, `stream` | The error of the call, or the end of a stream with an error. |
| `stream` | callee | `seq`, `payload`, `stream: { done: false }` | One item of a stream. |
| `stream` | callee | `seq`, `stream: { done: true }` | The end of a stream. |
| `credit` | caller | `credit` | The reader took items: the callee can send this number of items more. |
| `cancel` | caller | | The caller stops the call. The callee aborts its handler. |

- The `id` of a `request` is unique among the running calls of its sender on the connection. Each answer frame has the `id` of its request. A second request with the id of a running call gets the error `DUPLICATE_REQUEST`.
- The callee sends the next item of a stream only when it has credit. The caller gives credit in batches of half its window.
- A closed connection aborts each call that runs. The calls that wait for an answer fail, and their outcome is indeterminate: the other side can have run them.

### The sequence numbers of a stream

Each `stream` frame has the field `seq`. Without it, a duplicate frame gave a duplicate item. The field is an additive change of v1.

- The callee writes `seq` in each `stream` frame of a call. The first frame has 1, and each next frame has one more. The end frame has a number too.
- The numbers count within one request id. Each call starts at 1.
- The caller keeps the highest `seq` of each call. It drops a frame whose `seq` is not above that number. Thus a duplicate frame or a late frame gives no item.
- A `seq` that is more than one above that number shows a gap: the frames between the two numbers did not arrive.
- A frame without `seq` comes from an older peer. The caller takes it as before, without a check. A `seq` that is not a positive integer counts as no `seq`.
- An `error` frame that ends a stream has no `seq`.

The transports with these frames apply the rules: WebSocket in the two directions, the message port, and HTTP with NDJSON. The local transport has no frames. It gives the items of the handler in the process, so it has no `seq`.

### The rule of the receiver on a gap

The receiver writes a warning and continues the stream. A gap does not end the stream with an error. This rule follows the rule of "at most once":

- The protocol delivers each item one time or not at all. The callee does not send an item again, and the caller does not acknowledge an item.
- Thus the caller cannot get the lost items back. An error also loses each later item, and a retry of the call can give the first items again.

The receiver reports the gap in three ways:

1. The item after the gap has the metadata key `stream-gap` (`STREAM_GAP_METADATA_KEY`): the number of lost frames. This key does not cross the wire. The receiver removes a key with this name that the peer sent.
2. The console gets a warning with the id of the call and the number of lost frames.
3. The caller gives back the credit of the lost frames, as if the reader took them. Thus a gap does not make the window of the stream smaller.

A gap before the end frame gives only the warning, and the stream ends. The remote events have the same rule for the `seq` of their events (refer to "Remote events").

### The shape of a frame

Each side examines the shape of each frame before it reads the fields (`checkFrame` in `adapters/websocket/shared/frame.ts`).

- A frame is a JSON object. Its `id`, when it is present, is a text, and its `type` is a text.
- The fields `metadata`, `status`, `error` and `stream` are JSON objects, or they are absent or `null`.
- The field `method` has the texts `service` and `operation`, and the field `path` is a list of texts.
- The server answers a frame of another shape with an `error` frame that has the code `INVALID_REQUEST` and the `id` of the frame. The connection stays open.
- The client drops a frame of another shape, with a line on the console.
- An unknown field and an unknown frame type pass the check. The rules of "Reserved frame types" apply to them.

### The heartbeat

- The client sends `{"type":"ping"}` frames, and the server answers with `{"type":"pong"}`.
- The server sends WebSocket ping control frames. A connection that misses two pongs one after the other closes.
- While the send buffer of a connection holds more than its high-water mark (1 MiB by default), the server does not read the frames of the connection. It reads them again when the socket wrote the buffer down to the mark.
- While the server does not read the frames of a connection, it cannot read a pong. A frame that the server wrote since the last ping then counts as the pong. Thus a peer that reads slowly stays open, and a peer that does not read closes.

### Reserved frame types

- The type `event` is reserved. No side of v1 sends it. Since 0.9.0 the WebSocket client ignores such a frame, as a frame of an unknown type.
- The server answers a frame of an unknown type with an `error` frame that has the id of that frame. The client ignores such a frame.

## Remote events

A peer subscribes to the topics of the event bus of another peer with a call of the procedure `events.subscribe`. [EVENTS.md](./EVENTS.md) specifies the design. The subscription uses the frames of a call, so it adds no frame type to v1:

- The request has the input `{"topics":[...]}`, with 1 to 64 topic names.
- The answer is a stream without an end. The first item is `{"type":"subscribed","topics":[...]}`. Each other item is `{"type":"event","topic":...,"data":...,"seq":...}`, with `dropped` after a loss.
- An event has two numbers. The `seq` of the frame counts the frames of the call, and the `subscribed` item has the number 1. The `seq` of the event, in the payload, counts the events of the subscription.
- A gap in each number shows a loss, and the stream continues. The `seq` of an event also counts the events that the publisher dropped, so a gap there does not show a gap of the frames.
- The `credit` of the request is the backpressure. When the queue of a subscription is full, the publisher drops its oldest event.
- A `cancel` is the unsubscribe. A closed connection ends each subscription of the connection.
- A topic outside the topic rule of the host gives `TOPIC_NOT_FOUND`. A topic that the publisher refuses gives `FORBIDDEN` with the reason `topic-not-allowed`.
- When `clear()` of the bus of the publisher removes a listener of a subscription, the stream ends with an `error` frame `TOPIC_CLEARED`. The code is not retryable.
- Two subscribers of one topic on one transport share one call. The wire thus gets one `request` and one `cancel`, as for one subscriber.
- Over HTTP, the subscription is an NDJSON stream. Without NDJSON, the server answers `NOT_ACCEPTABLE`. A quiet subscription gets keep-alive lines (refer to "The keep-alive of an NDJSON stream").

## Message port

`PortTransport` sends the frames of the WebSocket table over a message port: a Web Worker, a `MessageChannel` or a `worker_threads` port (roadmap R27).

- A port sends objects, not text, so a frame is an object without JSON.
- The `stream` frames have `seq`, and the receiver applies the rules of WebSocket.
- A port has no `hello` frame and no heartbeat. The two sides are parts of one application, and they come from one build.
- A call over a port has no time limit. The `signal` of a call stops it.

## Error codes

Each face gives the same code for the same failure. `packages/client/src/protocol.ts` holds the list (`ERROR_CODES`). The error registry of the client (`ERROR_REGISTRY`) takes the HTTP status and the retry flag of each code from this list.

An error of a handler with a code of its own keeps that code on each face, for a value and for a stream. The HTTP status follows the code:

- A code of the table gets the status of the table.
- Another code of `ERROR_REGISTRY` gets the status of the registry, for example 409 for `CONFLICT`.
- Each other code gets the status 500.
- An error with `retryable: false` does not get 503, because a 503 invites a retry at the HTTP level. It gets 500 with no `Retry-After` from the error, for example `UNAVAILABLE` with `retryable: false` (CLI-48).
- An error of a handler without a retryable flag gets the flag of its code in this table, or false. Thus `UNAVAILABLE` without a flag is retryable and gets 503.
- This default applies to each error before the first item (CLI-68). The handler throws before it gives its value or its stream, or its stream fails before its first item.
- After the stream starts, the HTTP status is 200, and an error ends the stream in-band. Refer to "The lines of an NDJSON stream".
- The in-band end is the `error` line of NDJSON, the `error` frame of WebSocket, or the `_meta` of the MCP result.
- An in-band end without a retryable flag before the first item gets the flag of its code. The HTTP status stays 200, because the stream started.
- An in-band end without a retryable flag after the first item gets false. The reader has items, and a retry can send them again (CLI-58).
- The items are the `item` lines of NDJSON, the `stream` frames with an item of WebSocket, or the items of the MCP result.
- A handler gives `retryable: true` when a retry is safe. Then the in-band end is retryable too, also after the first item.
- A handler gives `retryable: false` when a retry is not safe, for example after an effect. Then the end is not retryable, also before the first item.
- The retry middleware of the client retries only while no item reached the reader. Thus it sends a stream again when the first item is a retryable error.
- After the first item, the flag only tells the application.
- For a keyed call to a procedure that is not idempotent, the server keeps the response of the first try. A retryable end of its stream removes that response, as a retryable error response does. Thus the next try with the key starts the procedure again.
- A server with an idempotency store keeps that response after a restart too, for the same time.
- Without NDJSON, the server reads the stream and gives its last item as JSON. An error of the stream before its first item gets the flag of its code, and after an item false.
- This rule agrees with the rule of a cut (CLI-48): the flag is false when the call can have had its effect.

| Code | HTTP | Retryable | Meaning |
|---|---|---|---|
| `NOT_FOUND` | 404 | no | No procedure has the path, or the host does not expose it. |
| `NO_HANDLER` | 404 | no | The procedure has no handler here. |
| `NOT_EXPOSED` | 403 | no | A nested call reached a procedure that the host does not expose. |
| `NOT_DECLARED` | 403 | no | A nested call is not in the calls that the procedure declares. |
| `FORBIDDEN` | 403 | no | The capability of the call refuses it. The metadata key `reason` tells why. |
| `UNAUTHORIZED` | 401 | no | The request does not present the token of the server. |
| `VALIDATION_ERROR` | 400 | no | The input does not agree with the input schema. |
| `INVALID_REQUEST` | 400 | no | The request is not a valid request of the protocol. |
| `PROTOCOL_VERSION` | 400 | no | The other side speaks a newer version of the protocol. |
| `OUTPUT_VALIDATION_ERROR` | 500 | no | The output does not agree with the output schema. |
| `NO_OUTPUT` | 500 | no | The procedure gave no output. |
| `HANDLER_ERROR` | 500 | no | The handler threw an error without a code. |
| `INTERNAL_ERROR` | 500 | no | The server failed outside the handler. |
| `NOT_ACCEPTABLE` | 406 | no | The face cannot give the output: a stream without an end, and no NDJSON. Or the face keeps no handles. |
| `DUPLICATE` | 409 | no | An idempotency key gave a stream, and a stream cannot be given again. |
| `DUPLICATE_REQUEST` | 409 | no | A request with this id still runs on the connection. |
| `ABORTED` | 499 | no | The caller aborted the call. |
| `TIMEOUT` | 504 | no | The deadline of the call passed. |
| `UNAVAILABLE` | 503 | yes | The server cannot take the call at this time: it stops, or it is busy. |
| `CONNECTION_CLOSED` | 503 | yes | The connection closed before the call left. |
| `CONNECTION_NOT_FOUND` | 404 | no | The server has no connection with this id. |
| `TOPIC_NOT_FOUND` | 404 | no | The topic rule of the host has no topic with this name (remote events). |
| `TOPIC_CLEARED` | 410 | no | `clear()` or `clearAll()` of the bus of the host removed a listener of the subscription (remote events). |
| `VERSION_CONFLICT` | 409 | no | The current item does not have the version that the write expects. The metadata key `conflicts` has the current items (CLI-16). |
| `RATE_LIMITED` | 429 | yes | A limit of the host refuses the call. The metadata key `retry-after` gives the wait, and `reason` gives the cause. |

The HTTP client also gives two codes of `ERROR_REGISTRY` that no server sends. They have no HTTP status.

| Code | Retryable | Meaning |
|---|---|---|
| `STREAM_ENDED` | yes | The NDJSON stream ended without its `done` line and without its `error` line. The delivery is indeterminate. |
| `METADATA_TOO_LARGE` | no | The `X-Metadata` value is longer than 8192 characters. The request did not go. |

An error response without a string code in its body gets a code from its HTTP status, for example the response of a proxy (O74). The HTTP client takes the code and the retryable flag from the entry of the status in `ERROR_REGISTRY`.

- 408 gives `TIMEOUT`, and it is retryable. The server did not read the full request, so the call did not start. A server with its own code sends `TIMEOUT` with 504, and that `TIMEOUT` is not retryable.
- 500 gives `INTERNAL_ERROR`, and it is not retryable. The call can have had its effect.
- 599 gives `HTTP_NETWORK_CONNECT_TIMEOUT`, and it is retryable.
- A status without an entry gives the name of the status, for example `NOT_MODIFIED` for 304. Such a server error (5xx) is retryable.

### An error with a private message

The message of an error can hold data of the caller, for example the path of a file. Such an error has the metadata key `private-message` with the value `true`.

- The message goes to the caller as for each other error. The mark is only for the telemetry. A client writes the code of the error to its spans and its log records, and not the message.
- The HTTP body has the field `privateMessage: true`. The `error` line of a stream and the `error` frame of a batch have it too. The MCP result has it in `_meta`. The WebSocket `error` frame and the local face keep the key in the metadata.
- A client that does not know the mark ignores it. A server without the mark sends no key.
- `withPrivateMessage(error)` of `@procedures/client` sets the mark in a procedure. `hasPrivateMessage(error)` reads it.

### The conflicts of VERSION_CONFLICT

A collection write with an expected version (`expectedVersion` of `set` and `delete`, or of an item of `setBatch`) gives `VERSION_CONFLICT` when the current item has another version (roadmap CLI-16). The write changes nothing.

- The metadata key `conflicts` has one object for each id of a conflict: `{ id, expected, found, value, version }`.
- `expected` is the expected version, or `null` for no item. `found` tells if the id has an item at this time.
- `value` is the current item, when `found` is true. `version` is its version, or `null` for no item. An item without a version has no field `version`.
- The HTTP body has the field `conflicts` too. The WebSocket `error` frame and the local face keep the key in the metadata.
- `ClientError.metadata` gives the key to the caller. `versionConflictsOf(error)` of `@procedures/client` reads it, and `ApiStorage` gives a `VersionConflictError`.
- A storage without `versionOf` cannot test the precondition. It refuses the write with the code `PRECONDITION_NOT_SUPPORTED` (HTTP 500).

The column "Retryable" gives the default flag of a code. An error can have another flag. A call that the shutdown of a host cuts ends with `UNAVAILABLE` on each face, before or after its first item. Its flag is false when the call can have had its effect (CLI-48). Before its first item, the HTTP status of such a cut is then 500.

### The reasons of FORBIDDEN

A `FORBIDDEN` error tells its reason in the metadata key `reason`. The HTTP body has the field `reason` too.

| Reason | From | Meaning |
|---|---|---|
| `effects-undeclared` | The capability of the call | The procedure does not declare its effects, and the capability limits them. |
| `effects-exceeded` | The capability of the call | The procedure has an effect that the capability does not permit. |
| `clearance` | The output filter of the host | The clearance of the call does not permit the output. |
| `outside-root` | `@procedures/fs` | The path is outside the root of the files. |
| `host-not-allowed` | `@procedures/http` | The procedure refuses the host of the URL. |
| `topic-not-allowed` | The publisher of the events | The publisher refuses the topic. |
| `partition-not-allowed` | The collection procedures | The partition resolver of the collection refuses the partition of the call (CLI-17). |
| `write-not-allowed` | The collection procedures | The guard of the collection (`admission.guard`) refuses a write. The storage does not change (CLI-41). |
| `depth` | The depth limit of the host | The nested call is deeper than the option `maxDepth` of the host, 64 by default. Its handler does not start. |
| `origin-not-allowed` | The browser checks | The `Origin` of the request is not the origin of the server or a permitted origin. A cross-site request without a permitted origin gets it too. |
| `host-header-not-allowed` | The browser checks | The `Host` of the request is not a loopback name, an IP address or a permitted name (DNS rebinding). The check is on each listener. |
| `method-not-allowed` | The browser checks of HTTP | The HTTP method is `GET` or `HEAD`, and the option `allowGet` is off. |
| `media-type-not-allowed` | The browser checks of HTTP | The request body is not JSON. |

A deadline that passed before the procedure started gives the code `TIMEOUT`, not `FORBIDDEN`.

The browser checks are `checkBrowserRequest` of `packages/client/src/server/browser-guard.ts`. `procedureHandler`, `HttpServerTransport`, the WebSocket faces and the MCP endpoint use them. Each refusal has the code `FORBIDDEN` and the status 403. The HTTP faces also send the reason. The MCP endpoint does not send the reason at this time. A WebSocket upgrade gets only the status 403.

### The codes before wire v1

Before CLI-4, some faces gave codes outside the table. Since CLI-4, each face gives the code of the table:

| Former code | Former status | Code of wire v1 | Reason |
|---|---|---|---|
| `SERVER_STOPPED` | 503 | `UNAVAILABLE` | — |
| `FORBIDDEN_HOST` | 403 | `FORBIDDEN` | `host-header-not-allowed` |
| `FORBIDDEN_ORIGIN` | 403 | `FORBIDDEN` | `origin-not-allowed` |
| `METHOD_NOT_ALLOWED` | 405 | `FORBIDDEN` (403) | `method-not-allowed` |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | `FORBIDDEN` (403) | `media-type-not-allowed` |
| `"500"` of `Server` and `ServerError` | 500 | `INTERNAL_ERROR` | — |

- For one release, the client reads `SERVER_STOPPED`, `FORBIDDEN_HOST`, `FORBIDDEN_ORIGIN` and `"500"` of an older server as the code of wire v1. It also sets the reason.
- The client keeps `METHOD_NOT_ALLOWED` and `UNSUPPORTED_MEDIA_TYPE`. They are also the codes of the HTTP statuses 405 and 415 of each server.

### The limits of the calls

A host can limit the calls of each key, for example the writes of each tenant (CLI-40). The option `limits` of the host policy gives the limits. Each limit is a keyed limiter of `@mark1russell7/service/limiter`. The server takes one unit of each limit that covers a call, after the authentication and before the run. Thus each face has the same limits.

The server takes the units in the sequence of the limits. The first refusal stops the call. A limit before the refusal keeps its unit: the server does not give it back.

A procedure can make more calls with `ctx.client`, for example each step of `client.chain` and `client.parallel`. These calls are nested calls. A limit with `nested: true`, or without the field, also takes the units of each nested call that it covers:

- The server takes the units before the validation of the input of the nested call. A refused nested call does not start.
- The cover, the key and the cost of the limit get the call at each depth. `LimitedCall.depth` is 0 for the call of the caller, and 1 or more for a nested call. `LimitedCall.input` is the input of the call at that depth.
- The procedure gets the refusal as an error with the code, the wait and the cause. When the procedure does not catch the error, the caller gets the same response as a refusal before the run.

A limit with `nested: false` takes units only for the calls of a caller. Since `@procedures/client` 0.65.0, the default is `true`. Before 0.65.0, a limit without the field took units only for the calls of a caller.

A call above a limit gets `RATE_LIMITED`. The call did not start, thus a retry after the wait is safe. The error has these parts on each face:

- The metadata key `retry-after`: the wait in milliseconds. The HTTP body has it as `retryAfterMs`, and the MCP result has it in `_meta`.
- The metadata key `reason`: the cause. `limit` tells that the key used its limit. `cap` tells that the limiter holds its maximum of keys. `store` tells that the shared store of the counts failed.
- On HTTP, the status 429 and the header `Retry-After` in whole seconds, rounded up.

A circuit breaker does not count `RATE_LIMITED`, because the server is not unhealthy. The retry middleware waits at least for `retry-after` before the next try.

### The error policy of a server

The option `errors` of `Server`, `ProcedureServer` and the `serverOptions` of a host tells what an error tells the caller (CLI-80). `Server.handle()` applies it. Thus each face (HTTP, WebSocket, MCP, a message port) sends the same error. The policy applies to an error before a stream and to the error that ends a stream.

```typescript
new ProcedureServer({
  errors: {
    expose: "coded",
    map: (error) => (isDuplicateKey(error) ? new ServerError("The item exists", "CONFLICT") : undefined),
  },
  onError: (error, request) => logger.error({ err: error, id: request.id }),
});
```

- `expose: "all"` is the default. Each error goes to the caller with its code and its message, as before.
- `expose: "coded"` sends an error with a known code as it is: its code, its message, its retryable flag and its metadata. A known code is a code of the table or another code of `ERROR_REGISTRY`, for example `CONFLICT` or `BAD_REQUEST`. `isKnownErrorCode(code)` of `@procedures/client` does this check. The class of the error has no effect.
- The option `codes` adds the codes of the application, for example `codes: ["QUOTA_EXCEEDED"]`. Under `"coded"`, an error with one of these codes goes to the caller as it is.
- Under `"coded"`, each other error goes to the caller as `INTERNAL_ERROR` with the message `internal error`. It keeps its real retryable flag, because the flag tells nothing private: a transient `ECONNREFUSED` with `retryable: true` stays retryable.
- A hidden error keeps only the metadata keys of an allowlist: the option `keepMetadata`. The default is `DEFAULT_KEPT_METADATA`, the trace keys `traceparent` and `tracestate`. Each other key goes, also a key that the server does not know, for example `issues`. A `map` result keeps the same keys, and adds the keys of its own error. Thus no part of the raw error goes out: not its message, its cause, its details or its data.
- A code of the platform (`ECONNREFUSED`, `ENOENT`) and a number (a code of MongoDB) are not known codes. The codes `INTERNAL_ERROR`, `HANDLER_ERROR`, `UNKNOWN`, `OUTPUT_VALIDATION_ERROR` and `NO_OUTPUT` tell of a failure of the server, so `"coded"` hides their message too. For example, the message of `OUTPUT_VALIDATION_ERROR` names the fields and the values of the wrong output.
- The server gives each hidden error to its logger `onError` one time, with its message and its stack. Without `onError`, the server writes it to `console.error`.
- The server also gives each other failure to `onError` and to its `logger` one time, under each policy, also under `"all"`. A failure is an error with a code that is not known, or with one of the failure codes above. A code of `codes` is not a failure. Without `onError` and `logger`, the console gets no line for a failure that the caller sees.
- A `map` result is the decision of the host, so the server does not log its real error. `map` gets each error, so it can log one.
- The server applies `map` first, to each error. `map` gets the real error, of its own class, and the call: `{ path, transport }`. The face sets `transport`: `http`, `websocket`, `port` or `mcp`. 
- The result of `map` goes to the caller as it is, also with a code of the application. The server makes the usual error response of the result, so its `retryAfterMs` and the conflicts of a `VERSION_CONFLICT` error go out too. `undefined` gives the error to `expose`. A `map` that throws gives `INTERNAL_ERROR`.
- The server finds the real error of a response through two links. Neither link is a field of the response. One is the status object. The other is the request object, with the code and the message of the status. A middleware that copies the response or its status keeps a link. A status that a middleware makes for another error has no link, and `map` gets a `ServerError` of the status.
- The last-resort catch of each face applies the same policy: when `handle()` throws, or when the face cannot send the value (for example, a `BigInt` that JSON cannot encode). Under `"coded"`, the caller gets `INTERNAL_ERROR` with the message `internal error`. A face calls `lastResortError(handler, error, request)`, and `Server.exposeError()` applies the policy. The wait of a `map` result (`retryAfterMs`) goes out on this path too. HTTP, WebSocket, a message port and the tracked call of a host send it as `retry-after`. MCP sends it as `retryAfterMs` in `_meta`.
- A nested call of `ctx.client` does not go through `handle()`, so the procedure gets the real error. `LocalTransport` and `invokeProcedure()` also get the real error.
- The local face of a host (`localFace()`) uses `handle()`, so the policy applies to it too.

## MCP

The MCP face follows the MCP specification. An error result has `isError: true`, a text block with the message and the reason, and `_meta` with `code`, `retryable` and `reason`. An error with a wait also has `retryAfterMs` in `_meta` (CLI-40).

Each error result of a `tools/call` has `_meta` with `code` and `retryable` (CLI-80). This is true for an error response of the server, an unknown tool (`NOT_FOUND`), and the last-resort catch. The refusal of a task above the limit of the store has no `_meta`. An MCP protocol error (`McpError`, for example a tool that runs only as a task) is a JSON-RPC error, not a result, so it has no `_meta`.

The error of a stream also has `_meta` with `code` and `retryable` (CLI-48). Its flag follows the rule of an in-band end (refer to "Error codes", CLI-58, CLI-68). Before the first item, an error without a flag gets the flag of its code. After an item, it gets false.

- The name of a tool is the path with dots, for example `notes.list`, or the name of the option `toolName`. A path of one segment has its segment as its name, for example `morning`.
- Each tool name names one procedure. Two procedures can have one name after the join, for example `["a_b", "c"]` and `["a", "b_c"]` with `path.join("_")`. Then the face leaves out the two tools and writes the reason to stderr. Thus a call does not reach the wrong procedure.
