---
"@procedures/http": minor
"@procedures/sink": patch
"@procedures/bundle-assistant": patch
---

Each HTTP request has a client span, a duration metric and a trace header, and six faults of bodies and redirects are gone.

- Each request on the network gives one span of kind client and one point of `http.client.request.duration`, with the names of the semantic conventions. No signal has the path or the query.
- Each request carries the trace context of its span. The baggage goes only with an internal call, and only to the first origin. The option `requestSpans: false` of the module and of `createHostFetch` turns the signals and the headers off.
- A response to `HEAD` and a 304 for a file larger than the limit give their headers. Before, they failed with `RESPONSE_TOO_LARGE`.
- `http.json` reads a body with a byte order mark. Before, it failed with `BAD_JSON`.
- A redirect to a location with raw UTF-8 characters goes to the correct path.
- The parser of server-sent events reads each character one time. Before, one long event in small pieces cost quadratic time.
- The new option `maxItemBytes` is the maximum of `maxLineBytes` and `maxEventBytes` of each input. The default is 10 MiB.
- The span contains the look-up of the host name. A name with no address gives a span with the code of the resolver, for example `ENOTFOUND`.
- `@procedures/sink` continues to make its own client span, with the template of the route, so each request counts one time. The module of `geo` in `@procedures/bundle-assistant` does the same. A host that gives its own `createHostFetch()` to the sink or to `geo` sets `requestSpans: false`.

Two parts do not change here. The address parser stays a local copy, because the shared package for network addresses has no release. The mutation lane of this package comes in a change of its own.

Migration: a call of `http.ndjson` or `http.sse` with a limit of more than 10 MiB for one line or one event gets 10 MiB. Give `maxItemBytes` to `createHttpModule` to permit more. No package of this repository asks for more than 10 MiB, so the known consumers need no change.

MINOR: a new maximum for an input, before 1.0.0.
