# client

[![npm](https://img.shields.io/npm/v/@procedures/client?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/client)
[![CI](https://github.com/mark1russell7/client/actions/workflows/ci.yml/badge.svg)](https://github.com/mark1russell7/client/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2346c4)](LICENSE)
[![Site](https://img.shields.io/badge/site-live-2346c4)](https://mark1russell7.github.io/client/)

**Procedures as data for TypeScript.** You define a procedure one time: a path, a Zod input, a Zod output and a handler. Then you use it in the same process, over HTTP or WebSocket, from the `mark` CLI, or from Claude as an MCP tool. A program is plain JSON: calls, references to earlier results, and control flow. The client gives streams, middleware, retries and a cache.

**[The site](https://mark1russell7.github.io/client/)** has the [Composer](https://mark1russell7.github.io/client/composer/) (build a program from blocks, then start it in your browser), the [middleware lab](https://mark1russell7.github.io/client/lab/), the [procedure catalog](https://mark1russell7.github.io/client/catalog/) and the [status board](https://mark1russell7.github.io/client/status/).

[![A program of ten calls runs in the browser: the trace shows each call as it happens](packages/site/media/live-program.gif)](https://mark1russell7.github.io/client/composer/)

## Install

```sh
npm install @procedures/client zod
```

The packages need Node.js 22 or later. They are ES modules.

## Example

```ts
import * as z from "zod";
import { Client, LocalTransport, PROCEDURE_REGISTRY, allCoreProcedures, createProcedure, zodAdapter } from "@procedures/client";
import "@procedures/client/register"; // the control flow: client.chain and the others

// A procedure: a path, a typed input and output, and a handler
PROCEDURE_REGISTRY.register(
  createProcedure()
    .path(["greet"])
    .input(zodAdapter(z.object({ name: z.string() })))
    .output(zodAdapter(z.string()))
    .handler(async ({ name }) => `Hello, ${name}!`)
    .build(),
);
for (const p of allCoreProcedures) if (!PROCEDURE_REGISTRY.has(p.path)) PROCEDURE_REGISTRY.register(p);

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));
console.log(await client.exec({ $proc: ["greet"], input: { name: "Ada" } }));
// Hello, Ada!

// A program is JSON: the second step reads the result of the first step
const result = await client.exec({
  $proc: ["client", "chain"],
  input: {
    steps: [
      { $proc: ["client", "add"], input: { a: 2, b: 3 } },
      { $proc: ["client", "multiply"], input: { a: { $ref: "$last" }, b: 4 } },
    ],
  },
});
console.log(result.final);
// 20
```

Replace `LocalTransport` with `HttpTransport` or `WebSocketTransport` to use the same procedures on a server. [PROGRAM-FORMAT.md](packages/documentation/PROGRAM-FORMAT.md) tells the rules of programs.

## Compared with other tools

| | client | tRPC | JSON-RPC 2.0 | MCP TypeScript SDK |
|---|---|---|---|---|
| Unit of work | A procedure: path, Zod input and output, handler | A router of queries, mutations and subscriptions | A method name and its parameters | Tools, resources and prompts |
| Transports | In the process, HTTP (JSON or NDJSON streams), WebSocket, MCP over stdio, a CLI | HTTP and WebSocket links | Not part of the specification | stdio and Streamable HTTP |
| Programs as data | JSON programs with references and control flow | No | A batch of calls | No |
| Streams | Async generators, with flow control | Subscriptions | Notifications only | Progress notifications |
| Types on the client | A typed call for each path | End-to-end inference from the router type | No | JSON Schema of the tools |
| Maturity | Version 0.x, one author | Version 11, wide use | A stable specification | The official SDK |

tRPC is the better choice for type inference from server to client in one application. This repository is for procedures that many hosts use: a program, a CLI, a server and Claude.

## Packages

All packages are in `packages/`. The public packages are in the npm scope `@procedures`, and each one has a version of its own. The table gives the npm name, and the link goes to the folder.

| Group | Packages |
| --- | --- |
| Core | [`@procedures/client`](packages/client) (procedures, client, transports, middleware), [`@procedures/compiler`](packages/compiler) (the check and the compiler of programs), [`@procedures/systems`](packages/systems) (the timer law of systems for the client), [`@procedures/collections`](packages/client-collections) (data structures, and the functions of the root entry of `@mark1russell7/collections` as procedures), [`@procedures/store`](packages/client-store) (the program store), [`@procedures/signaldb`](packages/signaldb) (a SignalDB collection as the local copy of `HybridStorage`), [`@procedures/dag`](packages/client-dag) (dependency graphs, and `dag.traverse`) |
| Commands | [`@procedures/shell`](packages/client-shell), [`@procedures/git`](packages/client-git), [`@procedures/pnpm`](packages/client-pnpm), [`@procedures/npm`](packages/npm) (the npm registry), [`@procedures/docker`](packages/client-docker), [`@procedures/node`](packages/client-node), [`@procedures/vite`](packages/client-vite), [`@procedures/vitest`](packages/client-vitest), [`@procedures/cue`](packages/client-cue), [`@procedures/cli-run`](packages/client-cli), [`@procedures/gh`](packages/gh) |
| Data and services | [`@procedures/fs`](packages/client-fs), [`@procedures/http`](packages/http) (HTTP with a host allowlist), [`@procedures/json`](packages/json) (JSON and YAML transforms), [`@procedures/archive`](packages/archive) (tar.gz and zip with a check of each path), [`@procedures/llm`](packages/llm) (a language model: completions with tools, streams and structured answers), [`@procedures/text`](packages/text) (the passages of a folder of texts, ranked for a question with BM25), [`@procedures/s3`](packages/client-s3), [`@procedures/mongo`](packages/client-mongo), [`@procedures/sqlite`](packages/client-sqlite), [`@procedures/snapshot`](packages/client-snapshot), [`@procedures/splay`](packages/client-splay), [`@procedures/media`](packages/media) (media documents: a JSON record with a table of its files, and their upload in chunks that resume after a cut), [`@procedures/sink`](packages/sink) (the queries of the OTLP sink: slow spans, errors, services and traces), [`@procedures/pages`](packages/pages) (the catalog of view components, the chart documents and the page documents: list, rank, check, propose, read, change and draw), [`@procedures/eventlog`](packages/eventlog) (durable events as data: the envelope, the catalog entry of an event type, and their checks), [`@procedures/comments`](packages/comments) (comments on a target of any app: threads, replies, edits with their history, mentions, reactions and read marks), [`@procedures/people`](packages/people) (people, workspaces and projects as records, on the store of a host), [`@procedures/copilot`](packages/copilot) (a copilot for an app: an AI session of each person that reads the records of a host and proposes changes), [`@procedures/apps`](packages/apps) (an app as data: the manifest of `app/1` with its components and procedures, its checks, the rights of each call, and an engine that saves, proposes and publishes the apps of a host), [`@procedures/workflow`](packages/workflow) (the operations of a workflow document: make one, add a job, edit a step, add a need and examine it), [`@procedures/datastore`](packages/datastore) (a datastore as data: the catalog of its tables, columns and links, the capability list of a store, and one set of contract tests for each store) |
| Everyday data | [`@procedures/ics`](packages/ics) (calendars and recurrences), [`@procedures/mail`](packages/mail) (MIME and IMAP), [`@procedures/geo`](packages/geo) (geocoding and routes), [`@procedures/weather`](packages/weather) (forecasts), [`@procedures/exif`](packages/exif) (photo time and place), [`@procedures/notify`](packages/notify) (push notifications) |
| Libraries as procedures | [`@procedures/statistics`](packages/statistics) (the functions of `@mark1russell7/rigor-statistics`, made from its types), [`@procedures/structures`](packages/structures) (the operations of a finite set of names), [`@procedures/netdiag`](packages/netdiag), [`@procedures/generators`](packages/generators) (the functions of `@mark1russell7/rigor-generators`), [`@procedures/predicates`](packages/predicates), [`@procedures/rational`](packages/rational), [`@procedures/vex-domains`](packages/vex-domains), [`@procedures/vex-domains-quantity`](packages/vex-domains-quantity), [`@procedures/strategy-search`](packages/strategy-search), [`@procedures/strategy-space`](packages/strategy-space), [`@procedures/stack-setup`](packages/stack-setup), [`@procedures/crawler`](packages/crawler), [`@procedures/render-dsl`](packages/render-dsl), [`@procedures/highways`](packages/highways), [`@procedures/packing`](packages/packing), [`@procedures/layout-contract`](packages/layout-contract), [`@procedures/coeval`](packages/coeval), [`@procedures/market-sources`](packages/market-sources), [`@procedures/ireko`](packages/ireko), [`@procedures/typeset`](packages/typeset), [`@procedures/vex-compiler`](packages/vex-compiler), [`@procedures/vex`](packages/vex), [`@procedures/quantity`](packages/quantity), [`@procedures/algebra`](packages/algebra), [`@procedures/optional`](packages/optional) (the functions of the library of the same name), [`@procedures/optional-read`](packages/optional-read) (the typed reads of the entry `/read` of `@mark1russell7/optional`), [`@procedures/optional-schema`](packages/optional-schema) (its entry `/schema`), [`@procedures/collections-graph`](packages/collections-graph) (the graph functions of the entry `/graph` of `@mark1russell7/collections`), [`@procedures/collections-summary-tree`](packages/collections-summary-tree) (the summary tree of the entry `/summary-tree` of `@mark1russell7/collections`, kept as a handle), [`@procedures/collections-testing`](packages/collections-testing) (the checks of the entry `/testing` of `@mark1russell7/collections`), [`@procedures/files`](packages/files) (the functions of `@mark1russell7/files`), [`@procedures/chaos`](packages/chaos) (the functions of `@mark1russell7/rigor-chaos`), [`@procedures/package-id`](packages/package-id) (the functions of `@mark1russell7/package-id`), [`@procedures/market`](packages/market) (the functions of `@mark1russell7/market`), [`@procedures/proxy`](packages/proxy) (the functions of `@mark1russell7/rigor-proxy`), [`@procedures/testkit`](packages/testkit) (the functions of `@mark1russell7/rigor-testkit`), [`@procedures/service`](packages/service) (the functions of `@mark1russell7/service`), [`@procedures/ste-lint`](packages/ste-lint) (the functions of `@mark1russell7/ste-lint`), [`@procedures/api-report`](packages/api-report) (the functions of `@mark1russell7/api-report`), [`@procedures/boundaries`](packages/boundaries) (the functions of `@mark1russell7/boundaries`), [`@procedures/conventions`](packages/conventions) (the functions of `@mark1russell7/conventions`), [`@procedures/site-pages`](packages/site-pages) (the functions of `@mark1russell7/site-pages`), [`@procedures/bench`](packages/bench) (the functions of `@mark1russell7/rigor-bench`) |
| Tool commands | [`@procedures/restic`](packages/restic) (backups), [`@procedures/tailscale`](packages/tailscale) (the tailnet), [`@procedures/schtasks`](packages/schtasks) (the scheduled tasks of Windows), [`@procedures/powershell`](packages/powershell) (a PowerShell script with its pipeline as JSON values), [`@procedures/ps`](packages/ps) (the processes of Linux and macOS), [`@procedures/systemctl`](packages/systemctl) (the units of systemd), [`@procedures/ffmpeg`](packages/ffmpeg) (conversions and probes of media files), [`@procedures/etcdctl`](packages/etcdctl) (the keys and leases of etcd), [`@procedures/kube`](packages/kube) (a Kubernetes cluster with `kubectl` and `kind`), [`@procedures/linux-net`](packages/linux-net) (tc and iptables in a container), [`@procedures/browser`](packages/browser) (a PDF file or a screenshot of a page with an installed browser), [`@procedures/pdf`](packages/pdf) (the procedure `pdf.render`), [`@procedures/ocr`](packages/ocr) (the text of a PDF page or of an image, with OCR for a page with no text layer), [`@procedures/speech`](packages/speech) (the transcript of a recording with whisper.cpp), [`@procedures/claude-cli`](packages/claude-cli) (a turn of the Claude Code CLI as a process) |
| Rooms and buildings | [`@procedures/room-view`](packages/room-view) (the room model: read a room file of any version, check it, and give the marks of each layer), [`@procedures/electrical`](packages/electrical) (the electrical layer of a room: the known load of each circuit against its limit) |
| Private data | [`@procedures/ios-backup`](packages/ios-backup) (iPhone backups and messages), [`@procedures/privacy-scan`](packages/privacy-scan) (private data in text before a release) |
| Servers and MCP | [`@procedures/peer`](packages/client-server), [`@procedures/rtc`](packages/rtc) (real-time calls on WebRTC: the signal model, a relay with a long poll and a mesh in the browser), [`@procedures/talk`](packages/talk) (talks by voice: a dialog of turns, an order from a menu with each price from code, and a helper with prepared notes), [`@procedures/better-auth`](packages/better-auth) (the sign-in with Better Auth, and the principal of a request), [`@procedures/access`](packages/access) (the rights of a principal on a scope, and the output filter of a host), [`@procedures/server`](packages/server), [`@procedures/mcp`](packages/mcp), [`@procedures/mcp-server`](packages/client-mcp), [`@procedures/mcp-dev-tools`](packages/impl-mcp-dev) (an MCP server for Claude Code) |
| Tools | [`@procedures/mark`](packages/mark) (the `mark` CLI), [`@procedures/cli-kit`](packages/cli-kit) (a command line for any registry), [`@procedures/lib`](packages/client-lib), [`@procedures/procedure`](packages/client-procedure), [`@procedures/playground`](packages/client-playground), [`@procedures/schedule`](packages/schedule) (a cron for stored programs), [`@procedures/env`](packages/env) (environment variables, with the secrets masked) |
| Bundles | [`@procedures/bundle-dev`](packages/bundle-dev), [`@procedures/bundle-mcp`](packages/bundle-mcp), [`@procedures/bundle-assistant`](packages/bundle-assistant) (the opt-in tools of the assistant) |
| Private | [`site`](packages/site) (the website), [`documentation`](packages/documentation) |

Until October 2026, these packages had the scope `@mark1russell7` (for example `@mark1russell7/client-shell`). The general packages `@mark1russell7/cue`, `@mark1russell7/splay` and `@mark1russell7/docker-sqlite` keep their scope. <!-- scope-check: allow -->


## Use with Claude

`@procedures/mcp-dev-tools` is an MCP server with 91 developer tools: Docker, MongoDB, SQLite, CUE, Vitest and the workspace. Each tool call has a time limit, and a tool can use only the procedures that it declares. Add it to the MCP configuration of Claude Code:

```json
{
  "mcpServers": {
    "dev-tools": { "command": "npx", "args": ["-y", "@procedures/mcp-dev-tools"] }
  }
}
```

## Build and test

1. Install the dependencies: `pnpm install`
2. Build all packages: `pnpm build`
3. Start the tests: `pnpm test`
4. Examine the types: `pnpm typecheck`

`pnpm build` builds the packages in the sequence of their dependencies. Each package writes its output to its `dist/` folder. Git ignores `dist/`. [ONBOARDING.md](packages/documentation/ONBOARDING.md) tells more.

The fault cells of the harness of `systems` run in the workflow `harness.yml` on the WebSocket client and server of each commit. [harness/procedures-subject](harness/procedures-subject/README.md) tells more.

## Release

[RELEASE.md](packages/documentation/RELEASE.md) tells how the packages go to npm. `node scripts/check-packages.ts` examines each package as npm gives it.

## Other repositories

Some packages use general packages from other repositories: `cue`, `splay` and `docker-sqlite`. A general package does not use a package of this repository.

The release train updates the general packages. After each update, it starts `pnpm run release-train:update`. When the check of the wraps fails, this script writes the manifests of the wraps and the catalogs again. [scripts/release-train-update.ts](scripts/release-train-update.ts) tells the steps.

## License

MIT. Refer to [LICENSE](LICENSE).
