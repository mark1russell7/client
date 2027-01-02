# @procedures/mcp-server

[![npm](https://img.shields.io/npm/v/@procedures/mcp-server?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/mcp-server)

`@procedures/mcp-server` serves typed procedures as MCP tools to Claude and to other MCP clients. Its folder in the monorepo is `packages/client-mcp`.

- `createMcpHost()` builds a complete MCP host from a registry, a tool surface and a host policy.
- `McpServerTransport` is the MCP face of a `ProcedureServer`. The host uses it for each face.
- A procedure can ask the person at the caller for input or a confirmation (MCP elicitation).
- A procedure can tell the caller the progress of a long call. The caller can cancel a call.
- A procedure can declare the fields of its output that hold text from outside the host. The host shows that text in envelopes.

## Contents

- [Install](#install)
- [Start a host](#start-a-host)
- [The lean server](#the-lean-server)
- [The faces](#the-faces)
- [A host under the runner](#a-host-under-the-runner)
- [Questions to the person](#questions-to-the-person)
- [Progress and cancel](#progress-and-cancel)
- [Tasks](#tasks)
- [Text from outside the host](#text-from-outside-the-host)
- [The result of a tool](#the-result-of-a-tool)
- [The transport](#the-transport)
- [The face of a procedures host](#the-face-of-a-procedures-host)
- [The procedures of this package](#the-procedures-of-this-package)
- [Set up Claude](#set-up-claude)
- [The log records and the metrics](#the-log-records-and-the-metrics)

## Install

```bash
npm install @procedures/mcp-server @procedures/client
```

The package needs Node.js 22 or later. It has no dependency: its files have the code of the packages that it needs, for example the MCP SDK. The file `dist/THIRD-PARTY-NOTICES.txt` has their licenses.

The library needs `@procedures/client` next to it. A TypeScript project also needs the packages whose types are in the API of the host:

```bash
npm install --save-dev @modelcontextprotocol/sdk @procedures/mcp
```

## Start a host

`createMcpHost()` builds the registry, the expose rule, the host policy, the `ProcedureServer` and a transport for each face. It starts nothing: `start()` starts the faces.

```typescript
import { createRegistry } from "@procedures/client";
import { createMcpHost } from "@procedures/mcp-server";

const host = createMcpHost({
  registry: createRegistry(appModule),
  surface: { namespaces: ["app"] },
  readOnly: process.argv.includes("--read-only"),
  name: "app",
  version: "0.1.0",
});
await host.start();
console.error(`${host.tools().length} tools over stdio`);
```

The options:

| Option | Default | Function |
|---|---|---|
| `registry` | the global registry | The procedures of the host. |
| `modules` | none | Modules of procedures. Without `registry`, the host makes a registry of them. With `registry`, the host registers them in it. |
| `surface` | each procedure | The tools: a surface (`{ namespaces, exclude }`), keys and patterns (`["git.status", "fs.*"]`), or a function of the path. A list of keys gives a subset of tools. |
| `exclude` | none | Keys that are not tools, also when the surface matches them. |
| `readOnly` | `false` | With `true`, the tools are only the procedures that change nothing. Each call has that capability. |
| `policy` | strict calls | More of the host policy (`hostPolicy()` of `@procedures/client`): `strictCalls`, `timeout`, `interceptors`, `capability`, `resources`, `token`, `browser`. Refer to [Strict calls](#strict-calls). |
| `interceptors` | none | Interceptors after `policy.interceptors`. A function gets the registry and the expose rule of the host. |
| `serverOptions` | none | The options of `ProcedureServer` that the policy does not give: `autoRegister`, `collections`, `idempotency`. |
| `name`, `version` | `procedure-server`, `1.0.0` | The server info in the MCP handshake. |
| `instructions` | none | The instructions of the server. The MCP client gives them to the model. |
| `faces` | `{ stdio: true }` | The faces of the host. Refer to [The faces](#the-faces). |
| `elicitation` | ask the person | The rules of the questions to the person. Refer to [Questions to the person](#questions-to-the-person). |
| `untrusted` | tag `untrusted-content` | The envelopes of text from outside the host. |
| `content` | none | A hook that gives other text blocks for a result. |
| `json` | `pretty` | The JSON of the default text blocks: `pretty` (an indent of 2 spaces) or `compact` (one line, fewer tokens). |
| `toolFilter` | none | More filters of the tools: tags and internal procedures. |
| `toolName` | `git.status` | The name of the tool of a procedure, a function of the path. `(path) => path.join("_")` gives `git_status`. A server that moves to the host keeps its tool names. |
| `streamLimits` | 100 items, 30 seconds, 4 MiB | The limits of a stream that can continue without an end: `items` and `time`. The result of each stream shows at most `bytes` of text. The oldest items go first, and one line tells how many are missing. |
| `listing` | `each` | `search` lists three tools in place of each tool: one finds the tools, one describes a tool, and one starts it. |
| `tasks` | none | The store of the long calls. Refer to [Tasks](#tasks). |
| `debug` | `false` | With `true`, the host writes debug lines to stderr. |

The host has these parts:

| Part | Function |
|---|---|
| `registry`, `policy`, `server` | The registry, the `HostPolicy` and the `ProcedureServer` of the host. |
| `expose` | The expose rule: the procedures that are tools. |
| `transports` | One `McpServerTransport` for each face. |
| `start()`, `stop()` | These functions start and stop the faces. The calls in flight get the grace time. A host stops one time. Under `run()` of a service, `stop()` starts the staged stop of the service. |
| `closed` | A promise. It resolves when the host stopped. |
| `tools()`, `state()` | The tools of the host at this time, and the state of each face. |

The host does not build the options of `ProcedureServer` by hand. `hostPolicy()` and `procedureServerOptions()` of `@procedures/client` give them. The dev-tools server (`mark mcp`) and `mcp.serve` use `createMcpHost()` too.

### Strict calls

Strict calls are the safe default of an MCP host. A procedure of code without `metadata.calls` can use only the tools of the host in its nested calls. Thus a tool cannot reach a procedure that the host does not expose. A procedure with `metadata.calls` can also use the procedures that it declares.

To turn strict calls off, give `policy: { strictCalls: false }`. Turn them off only for a host whose tools you trust with each procedure of the registry.

## The lean server

The bin `procedures-mcp` serves the procedures of your bundles over stdio. It has no bundle of its own and no dependency, so npx installs only this package and your bundle.

```json
{
  "mcpServers": {
    "my-tools": {
      "command": "npx",
      "args": ["-y", "-p", "@procedures/mcp-server", "-p", "my-tools", "procedures-mcp"],
      "env": { "MCP_BUNDLES": "my-tools" }
    }
  }
}
```

| Variable | Default | Function |
|---|---|---|
| `MCP_BUNDLES` | none, and it is necessary | The bundles, with a comma between them. A bundle is a package with a `module` entry, or the path of a module file. |
| `MCP_SERVER_NAME` | `procedures-mcp` | The name of the server in the handshake. |
| `MCP_SERVER_VERSION` | `1.0.0` | The version of the server in the handshake. |
| `MCP_READ_ONLY` | `false` | With `true` or `1`, the tools are only the procedures that change nothing. |
| `MCP_LISTING` | each tool | With `search`, the server lists the search tools in place of each tool. |
| `MCP_TOOL_TIMEOUT_MS` | `600000` | The time limit of each call, in milliseconds. `0` is no limit. A text, or a value below zero, stops the start. |
| `MCP_DEBUG` | `false` | With `true` or `1`, debug lines go to stderr. |

- A bundle that imports `@procedures/client` declares it as a dependency or as a peer dependency, so npx installs it next to the server. Then the server uses the same copy.
- Without that package in the install, the server uses the copy in its own file. The first start is then the fastest: a module file with no import, or a bundle with all its code in its files.
- A bundle with its own copy of the client in its files gives the names of its untrusted fields in `metadata.untrusted`. A mark of `markUntrusted()` stays in one copy, so it does not reach the server.
- A tool with `taskSupport` in its metadata can run as a task. The server has a task store with the default limits and `normalCalls: true`. Refer to [Tasks](#tasks).
- The default export of a bundle is its `ProcedureModule`. Its `mcpNamespaces` give its tools. Without them, its own namespaces are its tools.
- `mcpNamespaces` and `mcpExclude` are lists of texts. Another value stops the start. An excluded key that matches no procedure gives a warning.
- The load of a bundle has a limit of 30 seconds. After it, the server stops with an error that names the bundle.
- An empty value of a variable is its default.
- Node.js 22 or later loads a module file. A module file in TypeScript needs a version of Node.js that removes the types.
- The settings of `@procedures/mcp-dev-tools` that need more packages, for example `MCP_FS_ROOT` and `MCP_PEERS`, stop the start. Start that server for them.

## The faces

Each face is one `McpServerTransport` on the server of the host. A host can have more than one face.

| Face | Function |
|---|---|
| `stdio: true` | The standard input and output. Over stdio, each method of `console` writes to stderr from `start()` on, because stdout carries the protocol. |
| `stdio: { stdin, stdout, stopOnEnd, redirectConsole }` | Other streams, for a test or an embedding. With `stopOnEnd: true` (the default), the host stops when the input ends. |
| `http: { path, allowedOrigins, allowedHosts, maxSessions, maxBodyBytes }` | Streamable HTTP on a listener of the app. Mount `host.handleHttp` on the listener. The face takes the browser checks of the policy, and the server checks the token of the policy. A deprecated `token` of the face becomes the token of the policy. |
| `sdk` | One or more MCP SDK transports, for example the `InMemoryTransport` of a test. |

When the client closes the input of stdio, the host stops, and `closed` resolves.

Each request over Streamable HTTP has one check of its credentials (CLI-2b). The server of the host admits the request one time (`admission()`), with the bearer token, the cookies, the headers and the query of the request. The admission uses the request hook of the policy (`principalOf`), the token check and the authenticate function of the server. Each request gets it: `initialize`, a tool call, the GET stream and the DELETE of a session. Each tool call of the request uses the admitted credentials, so the server does not do its checks again for it.

When the server reads cookies, the face trusts a request with a cookie only from a named origin (CSRF). A call over stdio or over a given SDK transport is local: it has the local marker `LOCAL_CREDENTIALS` (CLI-1). The peer of stdio is the parent process. Thus a host with a token serves the calls of its stdio face.

The Streamable HTTP face checks each request before the request reaches the MCP SDK. The face has no token check of its own.

- The browser checks come first, with `guardMcpRequest`. Each request must name a loopback host, an IP address or a host of `allowedHosts` (the default is `browser.allowedHosts` of the policy) in its `Host` header, on each listener. Thus DNS rebinding cannot reach the tools. An `Origin` header must name the server or a permitted origin (the default is `browser.allowedOrigins` of the policy).
- Then the admission of the server checks the credentials. With a token, each request sends `Authorization: Bearer <token>`. The scheme has any case, for example `bearer` (RFC 7235). The check is `tokenMatches` of the core: its time does not tell the token. A refused request gets 401 with a `WWW-Authenticate` header.
- The token of a host is the token of its policy. A `token` of the HTTP face of `createMcpHost` becomes the token of the policy, and two different tokens stop the host with an error. `McpServerTransport` refuses a token in its HTTP options: give the token to the server. Refer to [Deprecated token options](#deprecated-token-options).
- `guardMcpRequest` refuses a `token` option. The first call with it throws a `TypeError` that names the migration. Each later call with it gives a refusal with the status 500, without an error. Thus each request stays refused, and the log gets one error.
- A page of a named origin can read the answers and the session id, because the endpoint sends the CORS headers for it. The value `"*"` permits no cookies.
- A method that the endpoint does not have gets 405 with an `Allow` header. A GET or a DELETE without a session id gets 400.
- Only an `initialize` request starts a session. Thus a stray POST makes no MCP server. The body of each request has a limit of 4 MiB (`maxBodyBytes`).
- The face keeps at most 256 sessions by default (`maxSessions`, CLI-51). A new session above the limit closes the session that was idle longest: no task in progress and no open response (a call or a GET stream). When each session is busy, the new session gets 503 with a `Retry-After` header. A client that sends to a closed session gets 404, and a client of the MCP specification then sends a new `initialize`.
- Each live client of the MCP SDK keeps its GET stream open. Thus the limit does not close the session of a live client, and 256 is much more than the clients of one host. To serve more clients, give a larger `maxSessions`. `maxSessions: Infinity` turns the limit off.
- `assertLoopbackBind(host, allowRemote)` refuses a listener on an address that is not loopback, unless `allowRemote` is true. The endpoint has no listener, so the owner of the listener calls it.

### Deprecated token options

The server of the face checks the credentials of each request one time (CLI-2b, decision D13). The face has no token check of its own. The token options of the face go away in 0.79.0. Until then, they have these behaviors:

| Option | Behavior | Replacement |
|---|---|---|
| `faces.http.token` of `createMcpHost()` | It becomes the token of the policy. A different token in the policy throws an error. | `policy.token` |
| `httpOptions.token` of `McpServerTransport` | `start()` throws an error. | `new ProcedureServer({ token })` |
| `token` of `mcpFace()` | A token that is not the token of the policy throws an error. | `hostPolicy({ token })` |
| `token` of `guardMcpRequest` | The option is removed. The first call with it throws a `TypeError`, and each later call with it gets a refusal with the status 500. The function does only the browser checks. | The token check of the server, and `admission()` of the server for each request |

## A host under the runner

`host.declare(svc)` gives the host to a service of `@mark1russell7/service` (CLI-11). Then `run()` of the service starts the host, owns the signals, stops the host in stages and ends the process. The host does not start or stop by itself.

- The server of the host is the transport part `mcp`. Each storage of the server is a dependency.
- A host with a stdio face declares the trigger `stdin-close`. The end of the input starts the stop in stages, and the face does not stop the host by itself. With `stopOnEnd: false`, the host declares no trigger.
- The HTTP face has no listener. Mount `host.handleHttp` on an `httpTransport` of `@mark1russell7/service/http`, and declare that transport on the service.
- At the stop of the intake, the HTTP face ends the idle GET streams, as `mcpFace()` does (CLI-72). Thus the drain of the listener waits only for the calls and the tasks. Refer to [The face of a procedures host](#the-face-of-a-procedures-host).
- The HTTP face stays on the listener through the drain, as `mcpFace()` does (CLI-74). `host.handleHttp` has `until: "close transports"`, so mount the function itself. A function that wraps it loses `until`. Then give `{ until: "close transports" }` to `mount()`.

```typescript
import { createServer } from "node:http";
import { seconds } from "@procedures/client";
import { ephemeral, localDev, service } from "@mark1russell7/service";
import { httpTransport } from "@mark1russell7/service/http";

// Over stdio: the profile ephemeral and the trigger stdin-close
const stdioHost = createMcpHost({ registry, faces: { stdio: true } });
await stdioHost.declare(service("my-mcp").profile(ephemeral)).run();

// Over Streamable HTTP: a listener of the service, and the face at /mcp on it
const httpHost = createMcpHost({ registry, policy: { token }, faces: { http: {} } });
const knobs = { server_idle_close: seconds(5), server_idle_sweep_interval: seconds(1), server_retry_after: seconds(1) };
const listener = httpTransport(createServer(), knobs, { listen: { port: 3003, host: "127.0.0.1" } });
// The function has the stage of its mount: the face stays on the listener through the drain
listener.mount(httpHost.handleHttp);
// localDev leaves the three policies to the service
const svc = httpHost
  .declare(service("my-mcp-http").profile(localDev))
  .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
  .liveness({ type: "window", failAfter: seconds(45) })
  .startup(seconds(30));
svc.server("my-mcp-http.listen", listener.knobs, listener);
await svc.run();
```

The `localDev` profile has no policies of readiness, liveness and startup, so the example declares them before `run()`. The dev-tools server of `@procedures/mcp-dev-tools` (`runDevToolsServer()`) is an example of each mode.

## Questions to the person

A procedure can ask the person at the caller for input or a confirmation during a call. MCP elicitation is one face that answers. The shape is not specific to MCP: another face (a terminal) can answer the same questions.

```typescript
import { elicitConfirmation } from "@procedures/client";

handler: async (input, ctx) => {
  const answer = await elicitConfirmation(ctx, `Did you give the URL ${input.url} yourself?`, {
    consent: "user-provided",
  });
  if (!answer.confirmed) return { released: false, note: answer.reason ?? "The person said no." };
  return { released: true, by: answer.by };
};
```

The parts in `@procedures/client`:

- `ctx.elicit` is the function of the face. It is absent when no one can answer. Its `modes` tells which kinds of question the face can ask: `form`, `url`.
- `elicitInput(ctx, request)` asks a question with a form of fields. The fields are the primitive fields of MCP: text, number, yes or no, and choices.
- `elicitConfirmation(ctx, question)` asks a question of yes or no. `confirmed` is true only for an accepted yes.
- The procedures that a procedure starts ask the same person.

Each answer has an `action`:

| Action | Meaning |
|---|---|
| `accept` | The person, or the consent of the operator, gave the answer. `by` tells who: `person` or `operator`. |
| `decline` | The person said no. |
| `cancel` | The person closed the question without a choice, or the call aborted. |
| `unavailable` | No one can answer. `reason` tells why. The helpers do not throw for this case. |

The operator can give a consent when the server starts. Thus a server refuses input from the user without a consent of the operator. The host option `elicitation` has the rules:

| Option | Default | Function |
|---|---|---|
| `ask` | `true` | With `false`, the face does not ask the person, also when the client can. |
| `operatorConsent` | none | `true` for each question with a consent key, or a list of consent keys. |
| `timeout` | 5 minutes | The time that the face waits for the answer of the person. |

```typescript
const allow = process.argv.includes("--allow-user-provided") || process.env.POLITE_CRAWLER_ALLOW_USER_PROVIDED === "1";
const host = createMcpHost({
  registry,
  elicitation: { operatorConsent: allow ? ["user-provided"] : [] },
});
```

The order of the answers:

1. When the client can ask (it declares elicitation), the face asks the person. A decline of the person stays a decline.
2. When the question of the face fails (a timeout, a lost connection), the answer is `unavailable`. The operator does not answer: the person can see the question, and silence is not a consent.
3. When the client cannot ask, the consent of the operator answers. The operator answers only a form question with a consent key that the operator gave.
4. Else the answer is `unavailable`, with a reason.

Over Streamable HTTP, each question goes on the stream of its tool call.

## Progress and cancel

A procedure tells the caller the progress of a long call with `ctx.progress`:

```typescript
handler: async (input, ctx) => {
  for (const [index, url] of input.urls.entries()) {
    await fetchPage(url, ctx.signal);
    await ctx.progress?.({ progress: index + 1, total: input.urls.length, message: url });
  }
  return { done: input.urls.length };
};
```

- `ctx.progress` is present only when the client sent a progress token. Each update becomes a `notifications/progress` message.
- Only the call of the host gets `ctx.progress`, not its nested calls. Thus the values of one call stay in order.
- The function does not reject. A client that is gone does not stop the call.
- A stream does not need it: the face gives each item of a stream as progress. When the procedure of a stream uses `ctx.progress`, the face gives only those updates.
- When the client cancels a call (`notifications/cancelled`), `ctx.signal` of the procedure aborts.

## Tasks

A long call can run as an MCP task (MCP 2025-11-25). The client gets a task at once, polls its status, gets the result later, and can cancel the task. Two parts turn it on:

- The procedure declares it in its metadata: `taskSupport: "optional"` (a task or a normal call) or `taskSupport: "required"` (only a task).
- The host has a task store: the option `tasks`.

```typescript
const crawlSite = createProcedure()
  .path(["crawl", "site"])
  .meta({ description: "Crawl a site", effects: { reads: ["net"], writes: ["store"] }, taskSupport: "optional" })
  // input, output and handler as for each procedure
  .build();

const host = createMcpHost({ modules: [crawlModule], tasks: { maxRunning: 4 } });
await host.start();
host.tasks?.running(); // the tasks that did not end, for a status page
```

- The tool list gives `execution.taskSupport` of each such tool. Without the option `tasks`, the list does not give it, and each call is a normal request.
- A progress of the procedure becomes the status message of its task, for example `2 of 5 done`. The message holds only the counts, so no text of the work leaves its envelopes. A client that sent a progress token also gets the progress notifications.
- A cancel of the task (`tasks/cancel`) aborts `ctx.signal` of the procedure. The close of a session cancels its tasks, and the stop of the host cancels each task.
- Each task belongs to its session. A request of another session does not find it. A task without a session (stdio, an SDK transport) is visible only to the requests without a session. Such a request does not find the tasks of the HTTP sessions.
- The store runs at most `maxRunning` tasks at one time (8 by default). A task holds its place until its procedure returns, also after a cancel. A task above the limit starts, and then fails at once. Thus the client gets a task, and the result of the task gives the reason. A full store is different: refer to `maxStored` below.
- The time to keep a task (`ttl`) starts when the task ends. The store does not remove a task whose procedure still runs. The default is 1 hour. The `ttl` of the host has no other limit than more than 0. The store holds the `ttl` of a client between 1 second and 1 day.
- The results of all the tasks have at most 256 MiB of JSON (`maxStoredBytes`). A new result removes the oldest ended tasks of its session. A result with no room fails its task with a clear error.
- The store keeps at most 100 tasks that ended for one session, and also its tasks that run. It keeps at most 1000 tasks for all the sessions together (`maxStored`, CLI-51).
- A new task removes the oldest task of its own session that ended. The store can be full, and the session can have no task that ended. Then the request of the new task gets the error `-32600`, and the store keeps nothing of it. Thus a client cannot remove the results of another session. `maxStored: Infinity` turns the total limit off.
- The fair share (CLI-69) keeps one client from the whole store. The store keeps the last `reserve` slots (100 of 1000 by default) for the clients below their share. The rules follow this list.
- The function `shareKey` gives the client of a task. The default `mcpTaskShareKey` gives the principal of the request, else the session. The token of the host is the same for each caller, so it does not identify a client.
- The timers of the store use its `clock`. A test gives a fake clock.
- The call of a task cannot ask the person: the procedure gets no `ctx.elicit`.
- A normal call of an optional tool runs in the request, with the progress and the cancel of the request. A normal call of a tool with `taskSupport: "required"`, or a task for a tool without task support, gets the error `-32601`.
- With `tasks: { normalCalls: true }`, a tool with `taskSupport: "required"` also runs as a normal call. The list gives `"optional"` for it. Use it for a host that loads the tools of others: its client possibly has no tasks.
- With the search listing, `call_tool` can run as a task too, when the host has tasks.
- To share one store with other parts, give `tasks: { store: new McpTaskStore({ maxRunning: 4 }) }`. The host closes only a store that it made. A store together with an option of a new store is an error.

The fair share applies these rules to a new task of a client:

1. The share of the client is `maxStored / (k + 1)`. `k` is the number of clients with tasks in the store, the new client included. The `+ 1` keeps a share for the client that comes next.
2. When `reserve` slots or fewer are free, a client with its share or more gets no more tasks. Its new task replaces the oldest task of its session that ended. Without such a task, the request gets the error `TASKS_FULL`.
3. A client below its share gets a task while the store has a free slot.

Thus one client keeps at most `maxStored - reserve` tasks, also with many sessions under one principal. A session of another client still gets a task. `reserve: 0` turns the fair share off. The principal comes from `identify` of the handler of the face: the request hook, the token check and the authenticate function of the server.

```typescript
// One key for each tenant: the tasks of all the users of a tenant count as one client
const host = createMcpHost({
  modules: [crawlModule],
  tasks: { shareKey: ({ principal, sessionId }) => String(principal?.claims?.["tenant"] ?? sessionId ?? "local") },
});
```

## Text from outside the host

A procedure that gives text from outside the host (a web page, a mail) declares the fields of its output that hold it. Then a model gets that text apart from the data, as data and not as instructions.

```typescript
import { untrustedText } from "@procedures/client";

createProcedure()
  .path(["crawl", "read"])
  .meta({ description: "Read a stored page", untrusted: ["web_content"], effects: { reads: ["store"], writes: [] } })
  .handler(async (input) => ({
    doc: input.doc,
    web_content: [untrustedText(page.text, { url: page.url, capture: page.capture })],
  }));
```

- The value of an untrusted field is a text, an `UntrustedText` with its source, or a list of them.
- The first text block of the result has the data as JSON, without the untrusted fields.
- The second text block has a notice, then one envelope for each text: `<untrusted-content id="..." url="..." capture="...">`.
- A random id marks the start and the end of each envelope of one answer. A text cannot hold the name of the tag, in any case and with any dash or space. Thus a text cannot close its envelope.
- In the structured content and the output schema, each untrusted field is a string: the text of its envelopes.
- The host option `untrusted` changes the tag (`tag: "untrusted-web-content"`) and the notice. A tag starts with a letter. It has letters and digits, with single dashes between them. Another tag is an error at the start. Its `wrap` function replaces the envelopes.
- `createUntrustedEnvelopes()` gives the same envelopes for other uses.

The untrusted fields of a procedure stay untrusted in the output of each caller: `client.chain`, a procedure of `procedure.define`, or a procedure of code.

- The face finds these fields at each depth of the output. The first block has the data without them, and the second block has their envelopes.
- The attribute `field` of each envelope gives the path of its field, for example `pages.0.web_content`.
- In the structured content, each text of a nested field is in its envelope, and the field keeps its shape. Thus the content agrees with the output schema.
- The HTTP and WebSocket faces give the output as it is.

## The result of a tool

- A tool whose output schema is an object has an `outputSchema`. Each result then has `structuredContent`, and a text block for clients that do not read it.
- The hints of a tool (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) come from the declared `effects` of its procedure.
- `metadata.toolHints` of a procedure can make its tool look more dangerous than its effects. Refer to [Hint overrides](#hint-overrides).
- `metadata.title` of a procedure gives the `title` of its tool.
- A `bigint` in a result is its decimal text.
- A failed call gives `isError` with the code, the flag `retryable` and the reason in `_meta`. A failed stream gives its code and its flag too (CLI-48).
- A call that a limit of the host refuses gives the code `RATE_LIMITED`, and `_meta` also has `retryAfterMs`: the wait before a retry (CLI-40).
- The host option `content` can give other text blocks for a result that is a value. It gets the tool, the value and the default content, and it gives undefined for the default.
- The host option `json: "compact"` gives the JSON of the default blocks on one line. Use it in place of a content hook for that change only.

### Hint overrides

The declared effects stay the truth: the host enforces the effects, not the hints. An override can only make a tool look more dangerous:

| Hint | The only value of an override | Meaning |
|---|---|---|
| `readOnlyHint` | `false` | The tool can change something. |
| `idempotentHint` | `false` | A second call can change more. |
| `destructiveHint` | `true` | The tool can delete or overwrite data. |
| `openWorldHint` | `true` | The tool can reach systems outside the host. |

```typescript
createProcedure()
  .path(["notes", "read"])
  .meta({ description: "Read a shared note", effects: { reads: ["store"], writes: [] }, toolHints: { openWorldHint: true } });
```

The registry refuses each other value when the procedure registers, also when the effects give the same value. The type `ToolHintOverride` refuses it before the registry does. `toolHintsOf()` of `@procedures/client` gives the hints of a tool with its override.

## The transport

`McpServerTransport` is the MCP face of a `ProcedureServer`. `createMcpHost()` makes one for each face. Use it directly to add an MCP face to a server of your own:

```typescript
import { ProcedureServer, createRegistry } from "@procedures/client";
import { McpServerTransport } from "@procedures/mcp-server";

const registry = createRegistry(myModule);
const server = new ProcedureServer({ registry, autoRegister: true });
server.addTransport(new McpServerTransport(server, { registry, transport: "stdio", serverInfo: { name: "my-server", version: "1.0.0" } }));
await server.start();
```

- The tools follow the registry. When the list of tools changes, the transport sends `notifications/tools/list_changed`.
- The options `instructions`, `stdio`, `elicitation`, `untrusted` and `content` are the same as the options of the host.
- `toolFilter` selects the tools: `include` (a function of the path), `pathPrefix`, `includeTags`, `excludeTags` and `excludeInternal`.
- `transport: "http"` with `httpOptions` gives Streamable HTTP. The endpoint has no listener: mount `handleHttp` on a listener. `sdkTransport` connects an MCP SDK transport.
- `transport: "sse"` has no implementation, and `start()` throws an error that names `http`. The value goes away in 0.79.0.

## The face of a procedures host

`mcpFace()` gives the MCP face of a procedures host (`createProcedureHost()` of `@procedures/peer`). The face serves Streamable HTTP at a path of a listener of the host, next to the other faces.

```typescript
import { mcpFace } from "@procedures/mcp-server";

const faces = {
  http: true,
  mcp: mcpFace({ serverInfo: { name: "app", version: "0.1.0" } }),
  // A read-only MCP face of the same server
  mcpRead: mcpFace({ path: "/mcp-read", serverInfo: { name: "app", version: "0.1.0" }, narrowing: { effects: { writes: [] } } }),
};
```

| Option | Default | Function |
|---|---|---|
| `path` | `/mcp` | The path of the endpoint. |
| `token` | the token of the policy | Deprecated. The server of the host checks the token of the policy. Another token stops the factory with an error (CLI-2b). Refer to [Deprecated token options](#deprecated-token-options). |
| `allowedOrigins` | the origins of the policy | The browser origins that can send requests to the endpoint: a list, `"*"` or a function. |
| `allowedHosts` | the hosts of the policy | The host names that a request can name, besides the loopback names and the IP addresses. |
| `maxSessions` | 256 | The most sessions at one time. `Infinity` turns the limit off. |
| `maxBodyBytes` | 4 MiB | The largest body of a request, in bytes. |
| `narrowing` | none | A narrower capability for each call of the face, as a `CapabilityRequest` or a list of them. |

The other options are the options of [the transport](#the-transport), for example `serverInfo`, `instructions`, `listing` and `tasks`.

The face adds `narrowing` to each call as one more source of the narrowing key (`procedure-narrowing`). Thus the server applies the meet of all the sources: the capability of the policy, the request hook and the key of the caller.

- The read-only mode is `{ effects: { writes: [] } }`. The face then lists and starts only the tools that change nothing, as `mark mcp --read-only` does.
- A narrowing can only narrow. A part that asks for more than the policy gives has no effect.
- The face lists only the tools that the narrowed capability permits. The time of a narrowing limits each call, not the tools.
- A narrowing that is not valid stops the factory with an error. Examples are an unknown field and a clearance outside the order of the policy.

The face stops with the host (CLI-72). At the stop of the intake, the face does these steps:

- It ends the GET stream of each session without a task in progress. The response ends in the protocol, so a client of the MCP SDK connects again, to the next server.
- It keeps the GET stream of a session with a task in progress. The progress and the end of the task go on that stream. The stream ends with the work of the task.
- It refuses a new session and a new GET stream with the status 503 and a `Retry-After` header. The other faces refuse new work in the same way. A POST or a DELETE of a session goes on, so a call in progress completes.

Thus the drain of the listener waits only for the calls and the tasks. Before, each GET stream stayed open until the close of the face. Thus each stop with a connected client waited for the full cap of the drain.

The face stays on the listener through the drain (CLI-74). Its handler has `until: "close transports"`, as a `RequestHandler` of `@mark1russell7/service/http`. Thus the listener stays open until the stage `close transports`. During the drain, the face does these steps:

- It gives the answer of an elicitation, a cancel and a ping to the session. Thus a call that asks the person can complete.
- It refuses a new session and a new GET stream with its 503. A new tool call gets `UNAVAILABLE` from the server, and its procedure does not start.
- It ends the SSE stream of a cancelled call. The SDK sends no answer to a cancel. Before, that stream held the drain of the listener until its deadline.

Each other path of the listener gets 503 with `Retry-After`, and a new connection gets an answer. The cap of the drain does not change. Before, the listener closed at the stop of the intake. Thus a call that waited for an answer of the person waited until the cooperative abort.

## The procedures of this package

| Procedure | Function |
|---|---|
| `mcp.serve` | This procedure starts an MCP host over stdio with `createMcpHost()`. Without `namespaces`, the tools come from `mcpNamespaces` and `mcpExclude` of the bundles (default `@procedures/bundle-mcp`). Without a list, no procedure is a tool. The field `warning` of the output names each namespace with no procedure. The caller cannot stop the host: a program uses `prepareServe()`, which gives the host with `stop()` and `state()`. |
| `mcp.list-tools` | This procedure lists the procedures of the registry of the caller as MCP tools. The `name` is the key of the procedure. A host with `toolName` or `listing: "search"` gives its tools other names. |

`importBundles()` and `mergeSurfaces()` give the tool surface of some bundles. `surfaceRule()` of `@procedures/client` gives the expose rule of a surface. `importBundles()` loads the entry `./register` of a bundle, else `./register.js`.

## Set up Claude

`@procedures/mcp-dev-tools` is a ready MCP server with this package. Add it to the MCP configuration of Claude Code or Claude Desktop:

```json
{
  "mcpServers": {
    "dev-tools": { "command": "npx", "args": ["-y", "@procedures/mcp-dev-tools"] }
  }
}
```

The [README of mcp-dev-tools](../impl-mcp-dev/README.md) has the configuration.

## The log records and the metrics

The package writes its log records and its metrics through OpenTelemetry. The program registers the providers. With no provider, they cost nothing. A metric has no id of a session or of a task.

| Metric | Unit | What it gives |
| --- | --- | --- |
| `procedures.mcp.sessions.ended` | `{session}` | The sessions that ended. `mcp.session.end` is `evicted`, `deleted` or `closed`. |
| `procedures.mcp.refusals` | `{request}` | The requests that the HTTP endpoint refused, by the code in `error.type`. |
| `procedures.mcp.tasks.refused` | `{task}` | The refused tasks and results. `error.type` is `RATE_LIMITED`, `TASKS_FULL` or `RESULT_TOO_LARGE`. |
| `procedures.mcp.tasks.stored`, `procedures.mcp.tasks.running` | `{task}` | The tasks in the stores, and the tasks whose work runs. |

## License

MIT
