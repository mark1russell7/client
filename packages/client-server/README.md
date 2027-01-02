# @procedures/peer

[![npm version](https://img.shields.io/npm/v/@procedures/peer.svg)](https://www.npmjs.com/package/@procedures/peer)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen)](https://nodejs.org)

> Transport-agnostic peer for bidirectional RPC - exposes procedures and generates manifests

## Overview

`client-server` is a comprehensive server infrastructure package that enables transport-agnostic bidirectional RPC communication. It gives a peer-to-peer architecture where each peer can both expose procedures and call procedures on remote peers. The package supports multiple transport layers (HTTP, WebSocket, local) and includes automatic procedure discovery and manifest generation.

### Key Features

- **Transport-Agnostic**: Supports HTTP, WebSocket, and in-process transports
- **Bidirectional RPC**: Peers can both expose and call procedures
- **Automatic Discovery**: Peers exchange procedure manifests on connection
- **Manifest Generation**: Generate TypeScript and JSON manifests from registered procedures
- **Connection Management**: Track and manage multiple peer connections
- **One procedures host**: `createProcedureHost()` gives the parts of a service of `@mark1russell7/service` (CLI-7). It has no framework: the listener is the `httpTransport` of `@mark1russell7/service/http`.
- **Zero Configuration**: Auto-register all procedures from the global registry

## Architecture

```mermaid
graph TB
    subgraph "Peer A"
        PA[Peer Instance]
        PS[Procedure Server]
        REG[Procedure Registry]
        HT[HTTP Transport]
        WT[WebSocket Transport]

        PA --> PS
        PS --> REG
        PS --> HT
        PS --> WT
    end

    subgraph "Peer B"
        PB[Peer Instance]
        CL[Client]
        CT[Client Transport]
        DISC[Discovery]

        PB --> CL
        CL --> CT
        CL --> DISC
    end

    HT -.HTTP.-> CT
    WT -.WebSocket.-> CT
    DISC -.Discovery Protocol.-> PS

    style PA fill:#e1f5ff
    style PB fill:#ffe1f5
    style DISC fill:#fff4e1
```

### Component Hierarchy

```mermaid
graph TD
    SERVER[client-server] --> PEER[Peer]
    SERVER --> CONN[Connection Manager]
    SERVER --> DISC[Discovery System]
    SERVER --> MAN[Manifest Generator]

    PEER --> PSERV[Procedure Server]
    PEER --> TRANS[Transports]

    TRANS --> HTTP[HTTP Transport]
    TRANS --> WS[WebSocket Transport]
    TRANS --> LOCAL[Local Transport]

    CONN --> CLIENT[Client]
    CONN --> CTRANS[Client Transports]

    DISC --> ANNOUNCE[Announce Procedure]
    DISC --> WATCH[Procedure Watcher]

    MAN --> TS[TypeScript Generator]
    MAN --> JSON[JSON Generator]

    style SERVER fill:#4a90e2
    style PEER fill:#7ed321
    style CONN fill:#f5a623
    style DISC fill:#bd10e0
    style MAN fill:#50e3c2
```

## Installation

```bash
npm install @procedures/peer
```

Or with pnpm:

```bash
pnpm add @procedures/peer
```

### Dependencies

This package depends on:
- `@procedures/client` - Core client/procedure system
- `zod` - Schema validation
- `@mark1russell7/service` - The runner: the contracts of the parts, and `httpTransport` of `./http`
- `@mark1russell7/files` - The containment check of the paths of `staticFace()`
- `@mark1russell7/otel-ts` - The spans, the log records and the context of a call
- `@mark1russell7/text` - The text of a thrown value, and the escapes of a page

## Usage

### The procedures host

`createProcedureHost()` builds one procedures server with its faces, and gives the parts of a service. It starts nothing and installs no signal handler. The service of the process declares the parts, and only the entry of the process starts `run()` (decision D2).

```typescript
import { localDev, service } from "@mark1russell7/service";
import { hostPolicy, seconds } from "@procedures/client";
import { mcpFace } from "@procedures/mcp-server";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "@procedures/peer";

const host = createProcedureHost({
  registry,
  policy: hostPolicy({ token }),
  faces: { http: true, ws: true, mcp: mcpFace() },
  listen: [{ port: 3000, knobs: LOCAL_LISTENER_KNOBS }],
  collections: { notes: storage },
});
const svc = host
  .declare(service("app").profile(localDev))
  .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
  .liveness({ type: "window", failAfter: seconds(45) })
  .startup(seconds(30));
await svc.run();
```

- **The parts.** `host.parts` are the transports: the procedure server, the stop parts of each face, and an `httpTransport` for each listener. `host.dependencies` has one dependency handle for each storage. `host.controllers` has one route pattern for each face.
- **The faces.** `http` and `ws` are the faces of this package (`httpFace()`, `wsFace()`). `mcp` takes `mcpFace()` of `@procedures/mcp-server`. A face of another package is a function with the same shape.
- **The local face.** `localFace()` gives a face factory and a transport of `@procedures/client` (CLI-26). A `Client` on the transport sends its calls to the host from the same process, through the request tracking of the service. Each call has `LOCAL_CREDENTIALS`, and the drain aborts its signal. Each call has a handle scope, and its end closes the objects that are still open. The cold mode of `mark` uses it.

```typescript
import { ephemeral, service } from "@mark1russell7/service";
import { Client } from "@procedures/client";
import { createProcedureHost, localFace } from "@procedures/peer";

const local = localFace();
const host = createProcedureHost({ registry, faces: { local: local.face } });
const life = await host.declare(service("tool").profile(ephemeral)).run();
const client = new Client({ transport: local.transport });
```

- **The listeners.** The faces of a listener mount on its mount list, so they share one port. Without `listen`, the app mounts `host.handler` and `host.upgrade` on its own listener.
  - A face sets the stage at which its mount stops with the property `until` of its handler, as a `RequestHandler` of the service does (CLI-74). The default is `stop intake`.
  - The MCP face stays until `close transports`. Thus the listener stays open through the drain, and a call in progress gets the answer of an elicitation and its cancel.
- **The request tracking.** Each call goes through `life.request`, with the route `<face> <procedure>`. The function of the pattern gives the idempotency of each call: a repeatable procedure, a keyed call, or a call that runs one time (decision D3).
- **The readiness of the calls.** The option `controller.requires` names the dependencies of the service that each call needs. While a check of one of them fails readiness, the service refuses each call with `UNAVAILABLE` (CLI-45).
- **The streams.** Each call is a stream, and a unary call is a stream of one (decision D4). A stream stays in flight until its end. A cut after the first item ends the stream with an error line. Each cut has the code `UNAVAILABLE`, and its flag `retryable` tells if a retry is safe (CLI-48). Before the first item, the HTTP face answers 503 for a retryable cut and 500 for another cut.
- **The collections.** The option `collections` gives the storages. The host serves `collections.<name>.*` for each one.
- **The expose rule.** The rule of the policy applies to each procedure that the host serves, also to the collection procedures (CLI-47). A host with an expose rule must list the collection procedures that it serves, for example `collections.notes.*`. An `exclude` hides one of them, for example `collections.notes.clear`. The option `expose` of the host wins over the rule of the policy, for the server and for each face.
- **Always on.** `host.health`, `host.info`, `host.metrics` and `events.subscribe` stay on, whatever the expose rule says. The host pins them with `registerProcedures(procedures, { alwaysOn: true })`. The topic rule is the expose rule of `events.subscribe`.
- **The counts.** `host.metrics` gives the calls, the errors and the time of each procedure since the start.
  - `requests` counts only the calls that came from a caller of the host. `waitMs` is the part of their time in which the event loop had no work. When requests overlap, it is a lower bound of the wait.
  - `steps` of `client.chain` has the sum of the steps of the calls and the steps of the longest program.
- **The spans.** The host adds `tracingInterceptor` of `@procedures/client` as its outermost interceptor. With an SDK of OpenTelemetry, a call is a `SERVER` span, and a nested call is an `INTERNAL` span.
  - A call of a `Client` in the same process gives a `CLIENT` span and a `SERVER` span in one trace.
  - A policy can already have a tracing interceptor that makes spans. Then the host adds no second one.
  - `tracing: false` turns the default off. `createPeer()` has the same option.
  - With no SDK, the host makes no span.
- **No `/health` route.** The probes come from the runner (`probeHandler` or `probeServer`). A client checks a lockfile with `host.info` and the token of the lockfile.
- **The probes.** Each listener of the host answers the probes of the service under `/_probes` (CLI-9, decision D5). The handler is `probeHandler()` of `@mark1russell7/service/http`, and it mounts before the faces.
  - `GET /_probes/startup`, `/_probes/readiness` and `/_probes/liveness` answer 200, or 503 with `Retry-After`. `/_probes/readiness/<controller>` gives the readiness of one controller.
  - The probes answer each caller without the token and the browser checks. They give only the status and the name of the service. Each other path goes to the faces, with the token and the browser checks as before.
  - A listener does not answer the report (`/_probes/report`), because it names the checks and the dependencies. `host.health` gives the details with the token.
  - The probes stop when the intake stops. Then the listener closes, as without the probes, and a new connection is refused. `probes: { until: "close transports" }` keeps the listener open through the drain: the probes answer 503, and each other request gets 503 with `Retry-After`. A face until `close transports` keeps the listener open in the same way, for example the MCP face (CLI-74).
  - `probes: { prefix }` changes the prefix. `probes: false` turns the probes off, for example when the process has a probe server on a port of its own (`probeServer()`, or the option `probes` of `runProcedureHost()`).
  - `host.info.probes()` gives the base URL of the probes on each listener. Without `listen`, the app mounts `probeHandler()` on its own listener.

### A read-only face for a browser

`httpFace()` and `wsFace()` take two optional options for the calls of the face. With them, a host serves a second face pair next to its full faces. The server enforces the rules of each face, so a page cannot go around them.

```typescript
import { createProcedureHost, httpFace, wsFace, LOCAL_LISTENER_KNOBS } from "@procedures/peer";

const read = {
  narrowing: { effects: { writes: [] } },
  expose: ["programs.list", "programs.get", "procedure.get", "client.trace", "api.*"],
};
const host = createProcedureHost({
  registry,
  faces: {
    http: { basePath: "/rpc" },
    ws: { path: "/rpc/ws" },
    readHttp: httpFace({ basePath: "/rpc/read", ...read }),
    readWs: wsFace({ path: "/rpc/read/ws", ...read }),
  },
  listen: [{ port: 3000, knobs: LOCAL_LISTENER_KNOBS }],
});
// The page opens a second WebSocketTransport to /rpc/read/ws for its read calls
```

- **`narrowing`** (`CapabilityRequest` or a list of them): a narrower capability for each call of the face, as `mcpFace({ narrowing })` (CLI-43). The face adds it as one more source of the narrowing key (CLI-30). The server applies the meet of all the sources, so a `Procedure-Narrowing` header of the page cannot make the face wider. The nested calls of a call get the narrowed capability. Thus `client.chain` and a program of `procedure.define` cannot write through the face. A narrowing that is not valid stops the host with an error.
- **`expose`** (a list of patterns, a tool surface or a function): the procedures that the callers of the face reach, as `hostPolicy({ expose })`. The server meets it with the expose rule of the host, for the call and for each nested call. A call outside it gets `NOT_FOUND`, and a nested call of a data-driven procedure outside it gets `NOT_EXPOSED`. The rule applies to each procedure, also to `host.health`, `host.info`, `host.metrics` and `events.subscribe`.
- A face without these options serves the same calls as before. The option objects of `faces.http` and `faces.ws` take them too.

### The built files of a page

`staticFace()` serves the files of a folder, for example the `dist` folder of a Vite build. Thus an app with a page needs only the one listener of its host.

```typescript
import { createProcedureHost, staticFace, LOCAL_LISTENER_KNOBS } from "@procedures/peer";

const host = createProcedureHost({
  registry,
  faces: {
    http: true,
    ws: true,
    page: staticFace({ root: "dist", headers: { "Content-Security-Policy": "default-src 'self'; frame-ancestors 'self'" } }),
  },
  listen: [{ port: 3000, knobs: LOCAL_LISTENER_KNOBS }],
});
```

- Put the face last. The first face that takes a request serves it, so the procedure faces keep their paths.
- The face takes each `GET` and `HEAD` request under its `basePath` (default `/`). The face adds a `/` at the start of a base path that has none.
- Each path stays in `root`. A path that leaves it, also through a symbolic link, gets 404.
- A path with a segment that starts with `.` gets 404, so the `.env` or `.git` of a root stay hidden. Only `.well-known` is served.
- A missing root gives 404. The next request reads the root again, so the files of a later build are served.
- The option `types` adds content types by the extension of a file, for example `{ ".wgsl": "text/wgsl" }`.
- A `GET` request with one byte range gets 206 with that part. A range after the end of the file gets 416.
- A folder gives its `index.html`. A path of a folder with no `/` at its end gets 301 to the path with the `/`, so the relative links of the page work. A path with no file and no extension is a route of the page. A request that accepts `text/html` gets the `fallback` file (default `index.html`). Another request, for example a probe, gets 404. With `fallback: false`, each route gets 404.
- A route with a dot in its last segment, for example `/u/john.doe`, has an extension. It gets 404, not the fallback.
- By default, only a page of the same origin can show the files in a frame: `DEFAULT_STATIC_HEADERS` has `Content-Security-Policy: frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN`.
- A header of `headers` replaces the default header of the same name, in any case. A policy of your own replaces the default policy, so put a `frame-ancestors` rule in it.
- Each response also has `X-Content-Type-Options: nosniff`. A file has an `ETag`, and the same tag in `If-None-Match` gets 304, also in a list of tags.
- A read that fails gives 500, and its log record has the error and the path.
- The request tracking of the host tracks each request, so the drain of a stop waits for it.

### Parts for a handler of your own

A host can have a route that is not a procedure, for example a webhook, or a wrapper of a face. Three entries have the parts of such a handler. They register no procedures.

| Entry | What it gives |
| --- | --- |
| `@procedures/peer/http` | `readBytes` and `readBody` read a body to a limit, with a result and no throw. `sendJson` sends an answer that no cache keeps. `keepStage` gives a wrapper the mount stage of its face. `staleCheck`, `keepBody` and `limitConnect` are the parts of one retry of a forwarder. |
| `@procedures/peer/local-caller` | `localRefusal` gives the reason why a request does not come from a program of this computer: its peer, its `Host` header, or a header of a browser or a proxy. |
| `@procedures/peer/page-follow` | `createPageFollow` keeps an event stream of a page open. It opens the stream again from the last cursor after a cut or a silence. The option `reset` tells the page that the server does not know the cursor, so the page reads all its data again. |

```typescript
import type { IncomingMessage, ServerResponse } from "node:http";
import { readBytes, sendJson } from "@procedures/peer/http";
import { localRefusal } from "@procedures/peer/local-caller";

async function hook(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const refusal = localRefusal({ headers: req.headers, connection: { remoteAddress: req.socket.remoteAddress } });
  if (refusal !== null) return sendJson(res, 403, { error: refusal });
  const body = await readBytes(req, 64 * 1024);
  if ("error" in body) return sendJson(res, body.tooLarge ? 413 : 400, { error: body.error });
  sendJson(res, 200, { bytes: body.bytes.length });
}
```

### The copy of a session

When a person copies a session of Claude Code, the copy gets a new session id. A host that keeps the owner of each session id then does not know the copy. The entry `@procedures/peer/session-copy` finds the owner with plain functions. It starts no program.

```typescript
import { copyCandidates, copyCommand, copyFactsIn, copyVerdict } from "@procedures/peer/session-copy";

const candidates = copyCandidates(records, { home: "/home/someone", session });
const { stdout } = await run(copyCommand({ home: "/home/someone", session, candidates }));
const { outcome, candidate } = copyVerdict(session, candidates, copyFactsIn(stdout));
```

- The command reads only ids, counts and folders. No text of a transcript is in its output.
- `copyCommand` throws for a word that needs a quote in a shell. With `ssh: true`, the script has its quotes, because ssh joins the words.
- A line of a live session that does not parse fails the read: that session can be the old one.
- Two folders can have a session with the same id. The output then has one line for each folder, with the key of its folder, and the verdict keeps them apart.
- The procedures `session.copy.command` and `session.copy.verdict` give the same answers over each transport.

### Creating a Server Peer

`createPeer()` is for a process that has no service of its own: a test, or a host that a procedure starts (`server.create`). The peer builds a host with `createProcedureHost()`, declares its parts in a service of its own, and starts `run()` of `@mark1russell7/service` on a process port that installs no signal handler and never ends the process. `stop()` asks that lifecycle for its shutdown. A process that has a service of its own uses `createProcedureHost()` and `host.declare(svc)` in place of a peer.

A peer has one token, and it starts one time. The WebSocket face refuses an upgrade that the server does not admit: 401 without the token or for a refusal of the request hook, and 403 for a failed browser check.

```typescript
import { createPeer } from "@procedures/peer";

// Create a peer with HTTP and WebSocket transports
const peer = await createPeer({
  id: "my-server",
  transports: [
    {
      type: "http",
      port: 3000,
      host: "0.0.0.0",
      basePath: "/api",
      cors: true,
    },
    {
      type: "websocket",
      port: 3001,
      host: "0.0.0.0",
      path: "/ws",
    },
  ],
  autoRegister: true, // Auto-register all procedures from global registry
});

// Start all transports
await peer.start();

// Get active endpoints
console.log(peer.getEndpoints());
// [
//   { type: "http", address: "http://localhost:3000/api" },
//   { type: "websocket", address: "ws://localhost:3001/ws" }
// ]

// Stop the peer
await peer.stop();
```

### Using Server Procedures

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/peer/register"; // registers its procedures

const client = new Client({ transport: new LocalTransport({ registry: PROCEDURE_REGISTRY }) });

// Create a server
const result = await client.exec(["server", "create"], {
  transports: [
    { type: "http", port: 3000 },
    { type: "websocket", port: 3001 },
  ],
  autoRegister: true,
});

console.log(result);
// {
//   serverId: "peer-1234567890-abc123",
//   endpoints: [
//     { type: "http", address: "http://localhost:3000/api" },
//     { type: "websocket", address: "ws://localhost:3001/ws" }
//   ],
//   procedureCount: 42
// }

// Stop the server and free its ports
await client.exec(["server", "close"], { serverId: "peer-1234567890-abc123" });
```

### Connecting to Remote Peers

```typescript
import { seconds } from "@procedures/client";
import { connect } from "@procedures/peer";

// Connect to a remote peer
const connection = await connect({
  address: "http://localhost:3000/api",
  transport: "http", // Auto-detected from URL if omitted
  timeout: seconds(10),
  localPeerId: "my-client",
});

console.log(connection.remote);
// {
//   id: "conn-1234567890-xyz789",
//   remotePeerId: "peer-1234567890-abc123",
//   transport: "http",
//   state: "connected",
//   remoteProcedures: [
//     { path: ["git", "status"], description: "Get git status" },
//     { path: ["git", "add"], description: "Stage files" },
//     // ...
//   ],
//   connectedAt: Date
// }

// Call procedures on the remote peer
const gitStatus = await connection.client.exec(["git", "status"], { cwd: "/path" });

// Disconnect
await connection.disconnect();
```

### Procedure Discovery

The discovery system automatically exchanges procedure manifests when peers connect:

```typescript
import { discoveryAnnounceProcedure, getProcedureInfos, watchProcedures } from "@procedures/peer";

// Get all registered procedures
const procedures = getProcedureInfos();
console.log(procedures);
// [
//   { path: ["git", "status"], description: "Get git status" },
//   { path: ["git", "add"], description: "Stage files" },
//   // ...
// ]

// Watch for procedure changes
const unwatch = watchProcedures((event, info) => {
  console.log(`Procedure ${event}:`, info.path.join("."));
});

// Stop watching
unwatch();
```

### Manifest Generation

Generate TypeScript declarations or JSON manifests from registered procedures:

```typescript
import { generateTypeScript, generateJson, generateJsonString, getProcedureInfos } from "@procedures/peer";

// The git.* procedures of a registry. The types need the option `schemas`
const procedures = getProcedureInfos(registry, ([first]) => first === "git", { schemas: true });

// Generate TypeScript declaration
const tsDeclaration = generateTypeScript(procedures);

console.log(tsDeclaration);
// export interface Procedures {
//   "git.status": { input: { cwd?: string }, output: { ... } };
//   "git.add": { input: { files: string[], all?: boolean }, output: { ... } };
//   // ...
// }

// Generate JSON manifest
const manifest = generateJson(procedures);

console.log(manifest);
// {
//   procedures: [
//     {
//       path: ["git", "status"],
//       description: "Get git status",
//       inputSchema: { ... },
//       outputSchema: { ... }
//     },
//     // ...
//   ],
//   generatedAt: "2025-01-15T10:30:00.000Z",
//   version: "1.0.0"
// }

// Generate JSON string
const jsonString = generateJsonString(procedures);

// With a fixed time, equal procedures give an equal text
const fixed = generateJsonString(procedures, { generatedAt: "2025-01-15T10:30:00.000Z" });
```

### Using with Procedure Calls

```typescript
// Connect to remote server
await client.exec(["server", "connect"], {
  address: "http://localhost:3000/api",
  transport: "http",
  timeout: 10000, // the input is data: milliseconds
});

// Disconnect from server
await client.exec(["server", "disconnect"], {
  connectionId: "conn-1234567890-xyz789",
});

// Generate manifest
const manifest = await client.exec(["manifest", "generate"], {
  formats: ["json", "typescript"],
  namespace: ["git"],
  outputDir: "./generated",
});

console.log(manifest);
// {
//   json: { procedures: [...], generatedAt: "...", version: "..." },
//   typescript: "export interface Procedures { ... }",
//   filesWritten: ["./generated/procedures.json", "./generated/procedures.d.ts"]
// }
```

## API Reference

### Peer

#### `createPeer(options: PeerOptions): Promise<Peer>`

This function makes a new peer.

**Options:**
- `id: string` - Unique peer ID
- `transports: TransportConfig[]` - Transports to enable
- `autoRegister?: boolean` - Auto-register procedures from registry (default: true)
- `registry?: ProcedureRegistry` - Custom procedure registry (default: global)

**Returns:** Peer instance with methods:
- `start(): Promise<void>` - Start the parts of the host. A peer starts one time.
- `stop(options?: { grace }): Promise<void>` - Stop the parts in the sequence of the stages
- `getEndpoints(): PeerEndpoint[]` - Get active endpoints
- `getServer(): ProcedureServer` - Get underlying procedure server
- `getHost(): ProcedureHost` - The procedures host: its parts, its faces and its info
- `connections(): string[]` and `clientFor(id): Client` - The WebSocket connections, and a client of one

#### Transport Configurations

##### HTTP Transport

```typescript
{
  type: "http",
  port?: number,        // Default: 3000
  host?: string,        // Default: "127.0.0.1"
  basePath?: string,    // Default: "/api"
  cors?: boolean,       // Default: false
  corsOrigins?: string[], // Allowed origins
  urlStrategy?: "rest" | "rpc", // Default: "rest"
  token?: string,       // The secret that each request must send
  bodyLimit?: number    // The largest body in bytes. Default: 1 MiB
}
```

##### WebSocket Transport

```typescript
{
  type: "websocket",
  port?: number,        // Default: 3001
  host?: string,        // Default: "127.0.0.1"
  path?: string,        // Default: "/ws"
  origins?: string[],   // Allowed origins, besides the loopback origins
  token?: string        // The secret that each connection must send
}
```

##### Local Transport

```typescript
{
  type: "local"         // In-process communication
}
```

### Connection

#### `connect(options: ConnectOptions): Promise<Connection>`

Connect to a remote peer.

**Options:**
- `address: string` - Remote server URL
- `transport?: TransportType` - `http` or `websocket` (auto-detected from URL). `local` is an error: for calls in one process, use `localFace()`
- `timeout?: number` - Connection timeout in ms
- `localPeerId?: string` - Local peer ID to identify ourselves

**Returns:** Connection object with:
- `id: string` - Connection ID
- `remote: PeerConnection` - Remote peer info
- `client: Client` - Client for calling remote procedures
- `disconnect(): Promise<void>` - Disconnect from peer

#### `disconnect(connectionId: string): Promise<boolean>`

Disconnect a connection by ID.

#### `getConnection(connectionId: string): Connection | undefined`

Get connection by ID.

#### `getConnectionIds(): string[]`

Get all active connection IDs.

### Discovery

#### `discoveryAnnounceProcedure`

The procedure `_discovery.announce`. `connect()` calls it at the peer. It gives the id of the host and the procedures that the host serves.

#### `getProcedureInfos(registry?, expose?, options?): ProcedureInfo[]`

This function gives the procedures of a registry. The default is the global registry. `expose` is a function that gives true for each path of the result. With `{ schemas: true }`, each procedure has the JSON Schemas of its input and its output.

#### `watchProcedures(callback: (event, info) => void): () => void`

Watch for procedure registration/unregistration events.

### Manifest Generation

#### `generateTypeScript(procedures, options?): string`

This function gives the text of a declaration file. Each procedure needs its schemas, or its types are `unknown`.

**Options:**
- `generatedAt?: string | Date` - The time that the text shows (default: the time of the call)

#### `generateJson(procedures, options?): ProcedureManifest`

This function gives the JSON manifest of the procedures.

**Options:**
- `generatedAt?: string | Date` - The time that the manifest shows (default: the time of the call)

**Returns:**
```typescript
{
  procedures: ProcedureInfo[],
  generatedAt: string,
  version: string
}
```

#### `generateJsonString(procedures, options?): string`

This function gives the JSON manifest as a text.

## Procedures

### `server.create`

This procedure makes a peer that serves procedures, and starts it.

**Input:**
```typescript
{
  transports?: TransportConfig[],  // Default: [{ type: "http", port: 3000 }]
  autoRegister?: boolean,          // Default: true
  token?: string,                  // The secret that each request must send
  expose?: string[]                // The procedures to serve. Default: each procedure
}
```

**Output:**
```typescript
{
  serverId: string,
  endpoints: Array<{ type: TransportType, address: string }>,
  procedureCount: number
}
```

### `server.close`

This procedure stops a server of `server.create` and frees its ports.

**Input:**
```typescript
{
  serverId: string
}
```

**Output:**
```typescript
{
  success: boolean  // False when no server with this id runs
}
```

### `server.connect`

Connect to a remote server and discover procedures.

**Input:**
```typescript
{
  address: string,
  transport?: TransportType,  // Auto-detected from URL
  timeout?: number            // Default: 10000
}
```

**Output:**
```typescript
{
  connectionId: string,
  remotePeerId: string,
  remoteProcedures: ProcedureInfo[]
}
```

### `server.disconnect`

Disconnect from a remote server.

**Input:**
```typescript
{
  connectionId: string
}
```

**Output:**
```typescript
{
  success: boolean
}
```

### `server.connections`

This procedure gives the open connections of `server.connect`. The state is the present state: a WebSocket connection with no peer is not `connected`.

**Output:** `{ connections: { connectionId, remotePeerId, transport, state, remoteProcedureCount, connectedAt? }[] }`

### `server.call`

This procedure calls a procedure of a remote peer. Give the id of a connection, or an address for a connection that lives for one call.

**Input:**
```typescript
{
  connectionId?: string,
  address?: string,
  path: string | string[],  // For example "git.status"
  input?: unknown           // Default: {}
}
```

**Output:** `{ result: unknown }`

### `manifest.generate`

Generate procedure manifests in various formats.

**Input:**
```typescript
{
  formats?: ("json" | "typescript")[],  // Default: ["json"]
  namespace?: string[],                 // Filter by namespace
  outputDir?: string,                   // The folder of procedures.json and procedures.d.ts
  generatedAt?: string                  // The time that the files show, in ISO 8601. Default: the time of the call
}
```

**Output:**
```typescript
{
  json?: {
    procedures: ProcedureInfo[],
    generatedAt: string,
    version: string
  },
  typescript?: string,
  filesWritten?: string[]
}
```

### `_discovery.announce`

`connect()` calls this internal procedure at the peer. It gives the id of the host and the procedures that the host serves.

### `session.copy.command`

This procedure gives the records that can own a new session of Claude Code, and the command that reads the facts of its computer. It starts no program. The answer has no command when no record is a candidate.

**Input:**
```typescript
{
  home: string,                // The home folder of the user of the sessions
  session: string,             // The id of the new session
  records: { owner: string, session?: string, previous?: string, folder?: string }[],
  ssh?: boolean                // True for a command that ssh sends. Default: false
}
```

**Output:** `{ candidates: { owner, before, folder }[], command?: string[] }`

### `session.copy.verdict`

This procedure gives the outcome from the output of that command.

**Input:** `{ session: string, candidates: { owner, before, folder }[], output: string }`

**Output:** `{ outcome, candidate? }`

| Outcome | The state |
| --- | --- |
| `followed` | The new session is a copy of the session of one record. The host can give it the owner. |
| `old-live` | It is a copy, but the old session is live too. A person decides. |
| `two-owners` | Two records agree. A person decides. |
| `no-copy` | Its transcript shares no message with the transcript of a candidate. |
| `other-folder` | Its folder is not the folder of a candidate. |
| `not-live` | No live session has the new id. |

## Types

### Core Types

```typescript
export type TransportType = "http" | "websocket" | "local";

export interface ProcedureInfo {
  path: string[];
  description?: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
}

export interface PeerConnection {
  id: string;
  remotePeerId: string;
  transport: TransportType;
  readonly state: "connecting" | "connected" | "disconnected" | "error";
  remoteProcedures: ProcedureInfo[];
  connectedAt?: Date;
}
```

## Configuration

### Auto-Registration

By default, peers auto-register all procedures from the global `PROCEDURE_REGISTRY`. Disable this for manual control:

```typescript
import { createPeer } from "@procedures/peer";

const peer = await createPeer({
  id: "my-server",
  transports: [{ type: "http" }],
  autoRegister: false,
});

// Manually register procedures
peer.getServer().registerProcedures([myProcedure]);
```

### CORS Configuration

Configure CORS for HTTP transport:

```typescript
const transport: HttpTransportConfig = {
  type: "http",
  cors: true,
  corsOrigins: ["http://localhost:3000", "https://example.com"],
};
```

## Integration with Ecosystem

### With bundle-dev

The `bundle-dev` package includes `client-server` for development workflows:

```typescript
import "@procedures/bundle-dev/register"; // registers its procedures

// server.* procedures are now available
await client.exec(["server", "create"], { transports: [{ type: "http", port: 3000 }] });
```

### With client packages

Combine with other client packages for complete functionality:

```typescript
// Start a server that exposes git procedures
import "@procedures/git/register"; // registers its procedures
import { createPeer } from "@procedures/peer";

const peer = await createPeer({
  id: "git-server",
  transports: [{ type: "http", port: 3000 }],
  autoRegister: true, // Includes all git.* procedures
});

await peer.start();
```

## Advanced Usage

### Custom Transport Configuration

```typescript
import { createPeer } from "@procedures/peer";

const peer = await createPeer({
  id: "custom-server",
  transports: [
    {
      type: "http",
      port: 4000,
      basePath: "/rpc",
      corsOrigins: ["http://localhost:5173"], // the browser origins that can call the peer
    },
  ],
});

await peer.start();
```

### Multiple Peers

Run multiple peers in the same process:

```typescript
import { createPeer } from "@procedures/peer";

const publicPeer = await createPeer({
  id: "public-api",
  transports: [{ type: "http", port: 3000 }],
});

const privatePeer = await createPeer({
  id: "private-api",
  transports: [{ type: "http", port: 4000 }],
});

await publicPeer.start();
await privatePeer.start();
```

### Procedure Filtering

Generate manifests for specific namespaces:

```typescript
import { generateJson, getProcedureInfos } from "@procedures/peer";

const procedures = getProcedureInfos(registry);

// Only git procedures
const gitManifest = generateJson(procedures.filter(({ path }) => path[0] === "git"));

// Only fs procedures
const fsManifest = generateJson(procedures.filter(({ path }) => path[0] === "fs"));
```

## Error Handling

```typescript
import { ClientError, seconds } from "@procedures/client";
import { connect } from "@procedures/peer";

const connection = await connect({ address: "http://localhost:3000/api", timeout: seconds(5) });
try {
  await connection.client.exec(["git", "status"], {});
} catch (error) {
  // Each failure of a call is a ClientError with a code
  if (!(error instanceof ClientError)) throw error;
  console.error(`The call failed with ${error.code}: ${error.message}`);
} finally {
  await connection.disconnect();
}
```

## Performance Considerations

- **HTTP Transport**: Best for RESTful APIs and simple request/response patterns
- **WebSocket Transport**: Best for real-time, bidirectional communication with low latency
- **Local Transport**: Best for in-process communication with zero network overhead
- **Auto-Registration**: Minimal overhead - procedures are registered once at startup
- **Discovery**: Procedures are announced once per connection, then cached

## The root of the files

Under the root of a host (`mark --fs-root`, `procedure-server --fs-root`, `MCP_FS_ROOT`), `manifest.generate` writes its files only in a folder of the root. A relative `outputDir` starts at the root. The other procedures of this package reach no file.

## License

MIT

## Repository

https://github.com/mark1russell7/client/tree/main/packages/client-server

## Related Packages

- `@procedures/client` - Core client/procedure system
- `@procedures/bundle-dev` - Development bundle including server procedures
- `@procedures/git` - Git procedure implementations
- `@procedures/fs` - Filesystem procedure implementations
