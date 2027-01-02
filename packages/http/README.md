# @procedures/http

[![npm](https://img.shields.io/npm/v/@procedures/http?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/http)

```sh
npm install @procedures/http
```

HTTP requests as procedures. A host allowlist refuses loopback, private and link-local addresses by default. Each call obeys its deadline and a size limit.

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `http.request` | It sends a request with each method and gives the status, the headers and the body. | reads and writes `network` |
| `http.json` | It sends a GET or a POST of JSON and gives the parsed body. | reads and writes `network` |
| `http.ndjson` | It sends a GET or a POST and gives a stream of the JSON values of the lines. | reads and writes `network` |
| `http.sse` | It sends a GET or a POST and gives a stream of server-sent events. | reads and writes `network` |

- Each procedure can change remote data with a POST, so each procedure declares a write. `http.request` also sends a PUT or a DELETE.
- `http.ndjson` and `http.sse` declare `stream: { unbounded: true }`, because a server can send a stream without an end. A face that collects a stream refuses them or stops them at its limits.

```ts
import "@procedures/http/register";

await client.call(["http", "json"], { url: "https://api.github.com/repos/nodejs/node" });
await client.call(["http", "request"], { url: "https://example.com/upload", method: "PUT", body: "text" });
```

### The streams of a POST

An LLM API sends its answer to a POST as server-sent events. `http.sse` and `http.ndjson` take these request fields, next to `url` and `query`:

| Field | Meaning |
|---|---|
| `method` | `GET` or `POST`. The default is `POST` with `body` or `json`, and `GET` without them. |
| `json` | A body of JSON. The procedure sets `content-type: application/json`. |
| `body` | A body of text. The procedure sets `content-type: text/plain; charset=utf-8`. |
| `headers` | The headers of the request. A header of the input replaces a header that the procedure sets. |

```ts
const events = client.stream(["http", "sse"], {
  url: "https://api.example.com/v1/chat",
  headers: { authorization: `Bearer ${key}` },
  json: { prompt: "Hello", stream: true },
});
for await (const event of events) console.log(event.data);
```

- A POST of a stream gets the same host check, size limit of the request, time limits and deadline as the other requests.
- Two bodies, or a `GET` with a body, fail before the request with `VALIDATION_ERROR`.
- A stream does not take `bodyBase64`, `responseType`, `maxResponseBytes`, `redirect` and `maxRedirects` of `http.request`. It follows at most 5 redirects.

### The URL and the headers of a request

- `query` adds parameters after the query of the URL, and keeps the text of the URL. Thus the query of a signed URL stays correct.
- The procedures set the headers of the connection and of the framing, for example `content-length`. They ignore these headers of the input, as `fetch` does.
- A header with a bad name or a bad value fails with `VALIDATION_ERROR`. The message does not have the value.

## The hosts

The default module (`httpModule`) reaches each public host. It refuses these addresses:

- Loopback: `127.0.0.0/8` and `::1`
- Private: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` and `fc00::/7`
- Link-local: `169.254.0.0/16` and `fe80::/10`, with the cloud metadata address `169.254.169.254`
- Shared, multicast, documentation, benchmarking and reserved addresses
- An IPv6 address that holds one of these IPv4 addresses: IPv4-mapped, NAT64 and 6to4

A refusal is the error `FORBIDDEN` with the reason `host-not-allowed`. A server sends the reason in the metadata key `reason`.

`createHttpModule()` gives the same procedures with other hosts:

```ts
import { createRegistry } from "@procedures/client";
import { createHttpModule } from "@procedures/http/module";

const registry = createRegistry(createHttpModule({ allow: ["localhost:11434", "10.0.0.0/8", "*.corp.example"] }));
```

| Option | Meaning |
|---|---|
| `allow` | More hosts: a host name, a wildcard (`*.example.com`), an IP address or a CIDR range. Each entry can end with a port: `localhost:8080`, `10.0.0.0/8:443`, `[::1]:8080` or `[fd00::/8]:443`. |
| `publicHosts` | `false`: only the hosts of `allow`. The default is `true`. |
| `loopbackNames` | `false`: a public name of `allow` does not keep a loopback address, and it gets the new lookups. The default is `true`. |
| `maxRequestBytes` | The largest body of a request: a positive integer of bytes. The default is 10 MiB. |
| `maxResponseBytes` | The largest body of a response, and the maximum of each input: a positive integer of bytes. The default is 10 MiB. |
| `resolve` | The resolver of host names. The default is `dns.lookup`. A test gives its own resolver. |
| `loopbackWaitMs` | The longest time of the new lookups after a loopback answer. The default and the maximum is 30,000 ms. With 0, the check looks up one time, and writes no telemetry of the lookups. |
| `clock`, `random` | The clock and the random part of the waits between these lookups. A test gives a fake clock. |

### Rules

- A host name in `allow` lets the procedures reach each address of that name. `loopbackNames: false` removes the loopback addresses of a public name. A wildcard lets them reach the names under it, not the name itself.
- An IP address or a range in `allow` lets the procedures reach that address, also when a host name resolves to it.
- An entry without a port applies to each port. An entry with a port applies only to that port.
- The check resolves the host name and examines each address. The connection uses only the addresses that pass the check, so a second DNS answer cannot change the address.
- A name with a public address and a private address connects only to the public address.
- Each redirect goes through the same check before its connection.
- A bad entry of `allow` and a bad size limit make `createHttpModule()` throw.
- A name in `allow` has the form of a URL. `127.1` is `127.0.0.1`, and `bücher.example` is `xn--bcher-kva.example`.
- The refusal of a name tells the class of an internal address, for example `a private address`. The cause of the error has the addresses, for a log of the host.
- `hostOf(url)` and `portOf(url)` give the host without brackets and the port of a URL, for a rule of your own.
- A host gives `createHttpModule()` to `createRegistry()` before its bundles. Then it replaces the `httpModule` in the modules of a bundle.

### A public name with a loopback address

On some machines, the name of a public host resolves to a loopback address for a time, for example `127.0.0.2`. The check does not connect to it. It asks the same resolver again:

- Only a public name whose addresses are all loopback addresses gets a new lookup. A private address, a name of the local network and an IP address in the URL get none.
- The waits are 1, 2, 4 and then 8 seconds, less a random part of up to a quarter. The whole time is at most `loopbackWaitMs`.
- The lookups end one second before the time limit of the call. Thus the caller gets the refusal, and not a time-out. The abort of the caller stops the wait.
- The error names the host, its loopback addresses, the resolver and the count of the lookups. An example is `127.0.0.2 is a loopback address (the resolver of the operating system, 7 lookups in 28 s)`.
- The policy proxy looks each host up one time, because a page can have many blocked hosts.

A caller of `createHostFetch()` gives its time limit as `timeoutMs`. The lookups then end before that limit.

A server that takes the URLs of its users can set `loopbackWaitMs: 0`. Then a name with a loopback address gets its refusal at once.

The API of OpenTelemetry gets each lookup of such a name. The scope is `@procedures/http`:

| Signal | Name | Content |
|---|---|---|
| Counter | `http.host.lookups` | The lookups by `http.host.lookup.outcome`: `again`, `recovered`, `refused` or `failed` |
| Event of the active span | `http.host.lookup` | The host (`server.address`), the outcome, the number of the lookup, the addresses, the time from the first answer and the fault (`loopback`) |
| WARN log record | none | The same attributes, for each loopback answer |

### The host policy in other packages

`createHostFetch(options)` gives a `fetch` for GET and HEAD requests through the same checks. Its options are the options of `createHttpModule()`, and `readOnlyPost`. A procedure of another package uses it for a URL of its caller:

- `weather.forecast` uses it by default.
- `createGeoModule({ fetch })` and `createIcsModule({ fetch })` take it. Their default stays the global `fetch`, because their roots run in a browser.
- `mcpHostModules` of `@procedures/bundle-assistant` gives it to the modules of `geo` and `ics`. The dev-tools server puts them before its bundles.

```ts
import { createHostFetch } from "@procedures/http";
import { createGeoModule } from "@procedures/geo/module";

const registry = createRegistry(createGeoModule({ fetch: createHostFetch({ allow: ["osrm.lan:5000"] }) }));
```

A refusal is `FORBIDDEN` with the reason `host-not-allowed`. When the signal of the caller aborts, the function throws the reason of the signal, as `fetch` does. At `timeoutMs`, it throws a `TimeoutError`, as `AbortSignal.timeout()` gives it.

A service can take a query only in the body of a POST. `readOnlyPost` names the hosts of such services:

```ts
const hostFetch = createHostFetch({ readOnlyPost: ["sdmdataaccess.sc.egov.usda.gov"] });
await hostFetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(query) });
```

- An entry is a host name or an IP address, with a port or without one. It has no wildcard and no range.
- The default is no host, so the fetch refuses each POST. The host policy also examines a host of this list.
- A POST follows no redirect: the result is the response of the redirect.

The member `check(url, { method, signal })` of the fetch examines a URL with the same rules, and sends no request. It throws the refusal of the fetch, and nothing for a different fault. A caller with a pace starts it before the pace, so a refusal does not wait. `geoSend` of `@procedures/geo` does this.

The response has `headers`, with names in lowercase. The option `method: "HEAD"` reads only the headers of a page, for example for `frameRefusal`:

```ts
const response = await hostFetch(url, { method: "HEAD", signal: AbortSignal.timeout(5_000) });
const decision = frameRefusal(response.headers, { ancestor: "http://127.0.0.1:3000", page: response.url });
```

### A long call to a known address

The global `fetch` of Node.js ends a request when its answer does not start in 300 seconds. `longFetch(url, init)` has the arguments, the answers and the errors of `fetch`, and it has no such limit. The signal ends the wait. A connection that does not open in 10 seconds is an error. TCP keep-alive finds a host that goes away during the wait.

Read the body of each response, or call `response.body?.cancel()`. An unread body keeps its connection until the garbage collection of the response.

`longFetch` has no host policy. Use it only for an address in the configuration of the host, for example the address of a peer. For a URL of a caller, use `createHostFetch()`.

### The addresses and the local names

- `isPublicAddress(address)` tells if an IP address is public. `specialClass(bytes)` gives the class of an address that is not public.
- `isLocalName(hostname)` tells if a host name is a name of this computer or of the local network. The function reads no DNS.
- A local name is `localhost` or a name in the domain `localhost`, `local`, `internal` or `home.arpa`. The letter case and a final dot change nothing.
- The sources of the domains are RFC 6761, RFC 6762 (mDNS), RFC 8375 and the reservation of `internal` by ICANN in 2024.

```ts
import { isLocalName } from "@procedures/http";

isLocalName("printer.local"); // true
isLocalName("Router.Home.Arpa."); // true
isLocalName("myinternal.example"); // false
```

### The policy proxy for other programs

`startPolicyProxy(options)` starts a local forward proxy. The proxy applies the host policy to each request of another program, for example a headless browser.

```ts
import { createHostPolicy, startPolicyProxy } from "@procedures/http";

const proxy = await startPolicyProxy({
  policy: createHostPolicy({ allow: ["intranet.example"] }),
  onRefusal: (refusal) => console.warn(refusal.method, refusal.target, refusal.reason),
});
try {
  // Start the program with the flag `--proxy-server=${proxy.url}`
} finally {
  await proxy.close();
}
```

- The proxy listens on `127.0.0.1`, on a free port. `proxy.url` is its address, for example `http://127.0.0.1:41234`.
- A `CONNECT` request opens a tunnel to `host:port`. A browser sends `https:`, `wss:` and `ws:` requests in a tunnel.
- A plain request has an absolute `http:` URL, for example `GET http://a.example/page`. The proxy sends it to the host, and gives back the response.
- The proxy examines the host of each request with `checkHost`. The connection uses only the checked addresses, so a second DNS answer cannot change the address.
- The proxy gives the status 403 to a host that the policy refuses. The page of the 403 does not tell the reason.
- `proxy.refusals` gives the first 1000 refusals (`MAX_PROXY_REFUSALS`). `onRefusal` gets each refusal at its time. An error of `onRefusal` does not stop the proxy.
- A host with no address, a connection that fails and a response with a bad status (for example 99) get the status 502. Each other request gets the status 400.
- The proxy does not send the headers of one connection, for example `proxy-authorization` and `connection`.
- `proxy.requests` gives the number of requests that the proxy got, also each refused request. The value stays after `close()`.
- `close()` closes each open connection and the listener. Then the port is free. A second call does nothing.
- The default policy is `DEFAULT_HOST_POLICY`: each public host, and no other host.

`@procedures/browser` uses the proxy for its option `hostPolicy`.

Use the proxy only for one run, and close it at the end of the run:

- The listener has no token. While the proxy runs, each program on this computer can send requests through it.
- Such a program can reach each host that the policy permits. With an `allow` entry for an intranet host, it can reach that intranet host.
- The connections to the hosts have no idle time-out. `close()` closes them.

## Limits and time

- Each input of `http.request` and `http.json` has `timeoutMs`. The default is 30 seconds.
- The streams have no default time. `timeoutMs` stops the whole stream, and `idleTimeoutMs` stops a stream that gets no data.
- The deadline of the call (`ctx.capability.deadline`) and the abort of the caller (`ctx.signal`) also stop the call. The earliest event wins.
- A stop gives `TIMEOUT`, or `ABORTED` for an abort of the caller.
- `maxResponseBytes` limits the body of the response after its content encoding. The limit of the input can only be smaller than the limit of the module.
- `maxLineBytes` limits one NDJSON line, and `maxEventBytes` limits one event. The default of each is 1 MiB.
- The bytes of an event are the bytes of its data, with the line ends between its data lines. Comments and unknown fields do not count.
- A connection that does not open in 10 seconds fails with `CONNECTION`. TCP keep-alive finds a server that goes away during a long wait.
- The procedures decode `gzip`, `deflate` and `br`, also in a list, for example `gzip, br`. Another encoding fails with `BAD_ENCODING`. `http.request` with `responseType: "bytes"` gives its raw bytes. The size limit counts the decoded bytes, so a small compressed body cannot fill the memory.

## Redirects

- `redirect: "follow"` is the default. `maxRedirects` is 5 by default.
- `redirect: "manual"` gives the redirect response. `redirect: "error"` fails with `REDIRECT`.
- A 303 continues with a GET without the body. A 301 or a 302 after a POST also continues with a GET. A 307 and a 308 keep the method and the body.
- A redirect to another origin removes the headers `authorization`, `cookie`, `host` and `proxy-authorization`.
- The procedures do not use a user name or a password in the URL of a redirect.

## Errors

| Error | Code | Cause |
|---|---|---|
| `InvocationError` | `FORBIDDEN` | The module refuses the host (reason `host-not-allowed`). |
| `InvocationError` | `VALIDATION_ERROR` | The input is not correct, for example two bodies or a bad header. |
| `InvocationError` | `TIMEOUT` | `timeoutMs`, `idleTimeoutMs` or the deadline passed. |
| `InvocationError` | `ABORTED` | The caller aborted the call. |
| `HttpError` | `RESPONSE_TOO_LARGE`, `REQUEST_TOO_LARGE`, `LINE_TOO_LARGE`, `EVENT_TOO_LARGE` | A body, a line or an event is larger than its limit. |
| `HttpError` | `HTTP_STATUS` | `http.json`, `http.ndjson` or `http.sse` got a status outside 200 to 299. |
| `HttpError` | `BAD_JSON`, `BAD_CONTENT_TYPE`, `BAD_ENCODING`, `BAD_URL` | The response or the URL is not correct. |
| `HttpError` | `REDIRECT`, `TOO_MANY_REDIRECTS` | A redirect that the input does not permit. |
| `HttpError` | `CONNECTION` | The connection failed, also in the middle of a body, or the host name has no address. |

- `http.request` gives each status. A status of 400 or more is not an error.
- An `HTTP_STATUS` error has `status`. It also has `retryAfterMs` when the response has a `retry-after` header.
- `http.json` with `failOnStatus: false` gives the status. A body that is not JSON then gives its text.
- A stream procedure waits for the status. A refused host or a bad status fails the call before the first item.

## Server-sent events

- The parse obeys the rules of the HTML standard. One rule is different: the reconnection time of a block without data goes to the next event. A line ends at CR, LF or CRLF. A blank line sends an event. A line that starts with a colon is a comment.
- An event has `event` (`message` by default), `data`, the last event ID `id` and `retry`.
- The procedure does not connect again after the end of the stream. To continue, a caller sends the last ID in `lastEventId`.
- A redirect of a POST obeys the rules of the redirects. A 303, or a 301 or 302, continues with a GET without the body.

## The frame rules of a response

A page can refuse to show in a frame of another page. `frameRefusal(headers, { ancestor, page })` gives the decision of a browser. It uses no network.

```ts
import { frameRefusal } from "@procedures/http";

const decision = frameRefusal(response.headers, { ancestor: "https://a.example", page: response.url });
// { refused: true, by: "x-frame-options", detail: "X-Frame-Options is SAMEORIGIN, and https://a.example is another origin." }
```

- An enforced policy with `frame-ancestors` decides. Then the function ignores `X-Frame-Options`. Each such policy must accept the ancestor.
- Else `X-Frame-Options` decides, by the rules of the HTML standard. `DENY` refuses, and `SAMEORIGIN` refuses an ancestor of another origin.
- Values of `X-Frame-Options` that do not agree refuse each frame. `ALLOW-FROM` and unknown values do not refuse, as in a browser.
- `Content-Security-Policy-Report-Only` does not refuse.
- `parseCsp`, `sourceAllows` and `sourceListAllows` give the parts of the CSP3 rules: the policies of the headers, and the match of a source expression.

## Limits of this package

- The procedures do not use a proxy.
- The policy proxy does not decrypt a tunnel. It examines the host and the port of a tunnel, not the requests in it.
- Each request gets its own connection. The procedures do not keep connections open.
- The check and the connection use the same addresses. A server can still send a redirect, and the check examines it before its connection.

## The entries of one file

These entries have no dependency on `@procedures/client`:

| Entry | Content |
|---|---|
| `@procedures/http/address` | The classes of IP addresses, the CIDR ranges and the local names. It uses `isIP` of `node:net`. |
| `@procedures/http/frame` | The frame rules of a response. |
| `@procedures/http/parsers` | The parsers of NDJSON and of server-sent events. They use the global `Buffer` of Node.js. |

## Related packages

- [`@procedures/client`](../client): the core, with the capabilities and the deadline.
- [`@procedures/json`](../json): the transforms of JSON values.
