---
"@procedures/http": patch
---

`@procedures/http` keeps its rules in more cases, and tells more about its errors.

Requests:

- `query` keeps the text of the query of the URL, so a signed URL stays correct.
- A percent sign that starts no code in the user part of a URL is a text.
- The procedures ignore the framing headers of the input, for example `content-length`. A bad header, two bodies and a `GET` with a body give `VALIDATION_ERROR`.
- Each procedure has a limit of 10 seconds for the connection, and TCP keep-alive.
- A redirect to another origin removes the `host` header of the input. The user part of a redirect is not used and not shown.

Answers:

- A list of encodings (`gzip, br`) and `deflate` without its zlib header work. An empty body with an encoding is empty. Another encoding gives the new code `BAD_ENCODING`.
- A host name with no address and a connection that fails in the middle of a stream give `HttpError` with the code `CONNECTION` and the cause.
- `HttpError.retryAfterMs` has the time of a `retry-after` header.
- `ABORTED` has the reason of the signal as its cause.
- `return()` closes the connection of a stream that the reader did not start.

Server-sent events:

- One rule counts the bytes of an event for each size of the chunks. Comments and unknown fields do not count.
- The time of a long line grows with its length, not with the square of its length.
- A `retry` field without data goes to the next event, and a time that is not a safe integer is ignored. A byte order mark of a text chunk is removed.

Hosts:

- An IPv6 range of `allow` can have a port: `[fd00::/8]:443`. `allow` and `readOnlyPost` read a name in the form of the URL parser, so `127.1` and `bücher.example` work.
- The refusal of a name tells the class of an internal address, and the cause has the addresses.
- A size limit that is not a positive integer throws a `RangeError`.
- `timeoutMs` of `createHostFetch()` ends the request with a `TimeoutError`. The signal of `check()` stops a lookup that gives no answer.
- `longFetch()` obeys its signal while it reads the body of the request. A response to `HEAD` has no body, and the garbage collection of an unread response closes its connection.
- The policy proxy sends the chunked body of a `GET` or a `DELETE` with its framing.

Exports:

- The entries `/address`, `/frame` and `/parsers`, the functions `hostOf` and `portOf`, and the types `AllowEntry`, `AddressBytes`, `AddressRange`, `ScopeContext` and `HttpErrorOptions`.
- `@opentelemetry/api` is not a dependency of the package any more: only its tests use it.

PATCH: repairs, new exports and a new optional field, before 1.0.0.
