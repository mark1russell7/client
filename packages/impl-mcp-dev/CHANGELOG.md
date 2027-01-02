# @procedures/mcp-dev-tools

## 0.77.5

### Patch Changes

- 7ba2059: `@procedures/json` repairs small faults in paths, patches, merges, YAML and CSV, and has the new procedure `json.mergeThreeWay`.
  
  New:
  
  - The procedure `json.mergeThreeWay` joins two changes of one value and gives each conflict as data. `@procedures/bundle-mcp` keeps it out of the MCP tools.
  - `json.query` has the option `matchValues`. With `false`, each match has only its pointer.
  - `parsePointer` and `parsePath` have the option `prototypeKeys: "read"`. `json.query` uses it, so it accepts each pointer that it gives.
  - The parameters of the functions have the read-only type `JsonInput`, so a caller needs no cast.
  
  Changes of behavior:
  
  - `diffJson`, `mergePatch`, `applyPatch` and `stringifyYaml` refuse a value that is not JSON, with the code `NOT_JSON`.
  - `assertJson` accepts an object that is at two places of a value. It refuses an object that is in itself, and a value whose shared parts have more than 1,000,000 values in a copy.
  - `json.diff` gives the shortest list of changes of an array, up to a limit of work.
  - The work of `json.diff`, `json.merge` and `mergeThreeWay` no longer grows with the square of the depth.
  - `mergeThreeWay` keeps the order of the keys of `ours`. The new keys of `theirs` come after them.
  - In a path, the `$` of `$ref` or `$defs.a` is a part of the name. A quoted key has the escapes of RFC 9535, and another escape is an error.
  - The matches of `..` have each location one time.
  - `parseYaml` with `all: true` gives no null for an end marker with no document before it, and a text with one document and such a marker is not an error. The error of a second document names the option `all`.
  - `stringifyYaml` refuses a bad `indent` or `lineWidth` with the code `INVALID_YAML`.
  - `stringifyCsv` refuses the rows that `parseCsv` does not give again. These are a row with no field, a row with more fields than names, and an equal name two times.
  - `formulaSafe` also guards a formula after a separator in the text, and the full-width forms of the signs.
  
  The documents name RFC 7396 for the JSON merge patch. It replaces RFC 7386. In `@procedures/client`, `@procedures/collections` and `@procedures/mcp-dev-tools`, only this text and the description of an input change.
  
  MINOR of `@procedures/json`: before 1.0.0, a breaking change raises MINOR, and some functions refuse an input that they accepted before. PATCH of the others: no export changes.
- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/http@0.77.4
  - @procedures/bundle-mcp@0.77.2
  - @procedures/client@0.77.7
  - @procedures/mcp-server@0.77.3
  - @procedures/pnpm@0.77.3

## 0.77.4

### Patch Changes

- e1c092a: The tool of a running peer keeps its tool metadata on the server that forwards it.
  
  - The entry of a manifest has the new field `tool`: the title, the task support, the untrusted fields and the tool hints. A stub of `forwardedModule` and `peerModule` has them. Before, the manifest left them out. Thus a forwarded tool lost its task support, and its text from outside had no envelope. A mark of `markUntrusted()` at run time does not go over the wire, so declare `metadata.untrusted`.
  - The full server and the lean server have a task store. A tool with `taskSupport` can run as an MCP task on them, and its normal call continues to work.
  - The option `tasks` of `createMcpHost` has the new field `normalCalls`: a tool with `taskSupport: "required"` also runs as a normal call.
  - `@procedures/http` has the new function `longFetch`: a `fetch` with no time limit for the answer. A connection that does not open in 10 seconds is an error, and TCP keep-alive finds a dead host. The full server uses it for its peers, so `MCP_TOOL_TIMEOUT_MS` is the limit of a call. Before, the global `fetch` ended a call after 300 seconds without an answer.
  - The tool search ignores the words of a question, for example "how", "much" and "does".
- Updated dependencies [e1c092a]
  - @procedures/client@0.77.6
  - @procedures/http@0.77.3
  - @procedures/mcp-server@0.77.2

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.1

### Patch Changes

- 8820a26: `vitest.run` and `pnpm.install` take the options that people type most, so a typed call can do the work of a typed command.
  
  - `vitest.run` has the new optional inputs `maxWorkers`, `config`, `root`, `dir`, `projects`, `testNamePattern` and `bail`, and the reporter `dot`.
  - `pnpm.install` has the new optional inputs `noFrozen`, `offline`, `preferOffline`, `ignoreScripts` and `lockfileOnly`. It refuses `frozen` together with `noFrozen`.
  - Each new input is in the resource model `metadata.job`. A broker of leases keeps a run with one worker apart from a run with eight.
  
  The tools `vitest.run` and `pnpm.install` of the dev-tools MCP server show the same new inputs.
  
  A call with none of the new inputs starts the same command as before, and its key does not change.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies
- Updated dependencies [2bae9b2]
- Updated dependencies [5f589d1]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [7137c36]
- Updated dependencies [8820a26]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
- Updated dependencies [5c41889]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1
  - @procedures/mcp-server@0.77.1
  - @procedures/bundle-mcp@0.77.1
  - @procedures/pnpm@0.77.1

## 0.77.0

### Patch Changes

- @procedures/bundle-mcp@0.77.0
  - @procedures/pnpm@0.77.0
  - @procedures/client@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/mcp-server@0.77.0
  - @procedures/compiler@0.77.0

## 0.76.6

### Patch Changes

- @procedures/bundle-mcp@0.76.6
  - @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/mcp-server@0.76.6
  - @procedures/pnpm@0.76.6
  - @procedures/compiler@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/bundle-mcp@0.76.5
  - @procedures/compiler@0.76.5
  - @procedures/fs@0.76.5
  - @procedures/pnpm@0.76.5
  - @procedures/client@0.76.5
  - @procedures/mcp-server@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/bundle-mcp@0.76.4
  - @procedures/pnpm@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/mcp-server@0.76.4
  - @procedures/compiler@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/bundle-mcp@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/mcp-server@0.76.3
  - @procedures/pnpm@0.76.3
  - @procedures/compiler@0.76.3

## 0.76.2

### Patch Changes

- 473c168: The dev-tools server gives 14 more `cue` procedures as tools, 154 tools in total. The newer cue library describes each field of these functions, and the rule of the bundle makes such a procedure a tool. The new tools write nothing. No older tool changes.
- Updated dependencies [473c168]
- Updated dependencies [473c168]
  - @procedures/bundle-mcp@0.76.2
  - @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/mcp-server@0.76.2
  - @procedures/pnpm@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/bundle-mcp@0.76.1
  - @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/mcp-server@0.76.1
  - @procedures/pnpm@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Minor Changes

- 75d75e7: Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.
  
  `@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.
  
  A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.
  
  To move a host:
  
  1. Set `@mark1russell7/service` to `^0.15.1` in the host.
  2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
  3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.
  
  New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/mcp-server@0.76.0
  - @procedures/bundle-mcp@0.76.0
  - @procedures/pnpm@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/pnpm@0.75.1
  - @procedures/bundle-mcp@0.75.1
  - @procedures/client@0.75.1
  - @procedures/mcp-server@0.75.1
  - @procedures/compiler@0.75.1

## 0.75.0

### Patch Changes

- a631fca: `@procedures/mcp-server` has the bin `procedures-mcp`: a lean MCP server for the bundles of `MCP_BUNDLES`, with no default bundle. A package of tools can start it from npm, and it does not install the developer tools. The settings of the full server, for example `MCP_FS_ROOT`, stop its start. The package also exports the loader of the module files.
- a631fca: The diagnostics of these packages are log records with the trace context, and they do not go to the console.
  
  - `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
  - The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
  - `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
  - The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
  - `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
  - The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.
  
  A patch: no export and no type changes.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
  - @procedures/mcp-server@0.75.0
  - @procedures/bundle-mcp@0.75.0
  - @procedures/fs@0.75.0
  - @procedures/pnpm@0.75.0

## 0.74.1

### Patch Changes

- @procedures/pnpm@0.74.1
  - @procedures/bundle-mcp@0.74.1
  - @procedures/client@0.74.1
  - @procedures/fs@0.74.1
  - @procedures/mcp-server@0.74.1
  - @procedures/compiler@0.74.1

## 0.74.0

### Patch Changes

- f6887c1: `MCP_PEERS` and `mark mcp --peers` take a JSON array of peers. Each entry has `name`, `source` and an optional `tools` list of patterns.
  
  - Only the procedures of the peer that match a pattern go into the registry of the server. Thus no tool and no `call_tool` reaches the other procedures, for example the store of a site.
  - `host.peers` gives the count of the hidden procedures of each peer in `hidden`.
  - When the patterns match no procedure of the manifest, the peer gives no tools, and its state tells why.
  - The text form `name=source` does not change.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 333fc00: The dev-tools server refuses a global pnpm change, and a new bundle serves only the pnpm tools.
  
  - `mcp-dev-tools` refuses each call of a `pnpm` procedure with `global: true`, for example `pnpm.add` and `pnpm.remove`. The error has the code `FORBIDDEN`, and the command does not start. The refusal holds inside a program of `client.chain` too. A call with no `global` option works as before.
  - `bundle-mcp` has the new entry `@procedures/bundle-mcp/pnpm`. Its `mcpNamespaces` is `["pnpm"]`, and its `mcpExclude` is the `pnpm.*` list of the full bundle. Set `MCP_BUNDLES=@procedures/bundle-mcp/pnpm` to serve only the six pnpm tools. At start, the host holds approximately 114 MB of resident memory, against approximately 205 MB for the full bundle.
  - The exclusions of `pnpm.*` are in `pnpm-exclude.ts`, shared by the two bundles.
  
  A patch: the rule of decision D13 gives a PATCH to an additive change, and the new entry and the refusal do not change a tool of the full bundle.
- f6887c1: The operations of the workflow builder are tools of the dev-tools MCP server.
  
  - `bundle-mcp` adds the module of `@procedures/workflow`, and `workflow` joins `mcpNamespaces`. The server gets these tools: `workflow.create`, one tool for each operation of the table `OPERATIONS`, and `workflow.check`.
  - Each workflow tool is read only: it gives a new document and stores nothing. Its catalog is the tool list of the call.
  - `@procedures/workflow` gives each input field a description. The new export `FIELD_DESCRIPTIONS` holds the texts for the fields of the core table.
  - The new parity test of `mcp-dev-tools` fails when an operation of the builder has no procedure, no tool or no pin in the snapshots.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- f6887c1: `workflow.outputChoices` is a new procedure and a new tool of the dev-tools MCP server. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes. The right `workflows.read` of `@procedures/apps` permits it, because it changes nothing.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [333fc00]
- Updated dependencies [6d09833]
- Updated dependencies [92e9dd3]
- Updated dependencies [0050a3b]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0
  - @procedures/bundle-mcp@0.74.0
  - @procedures/pnpm@0.74.0
  - @procedures/fs@0.74.0
  - @procedures/mcp-server@0.74.0

## 0.73.0

### Patch Changes

- @procedures/bundle-mcp@0.73.0
  - @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/mcp-server@0.73.0
  - @procedures/pnpm@0.73.0
  - @procedures/compiler@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [5f7729d]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
- Updated dependencies [dd5ca2e]
  - @procedures/pnpm@0.72.0
  - @procedures/compiler@0.72.0
  - @procedures/bundle-mcp@0.72.0
  - @procedures/client@0.72.0
  - @procedures/fs@0.72.0
  - @procedures/mcp-server@0.72.0

## 0.71.5

### Patch Changes

- Updated dependencies [89e7385]
  - @procedures/bundle-mcp@0.71.5
  - @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/mcp-server@0.71.5
  - @procedures/pnpm@0.71.5
  - @procedures/compiler@0.71.5

## 0.71.4

### Patch Changes

- 6fe9235: A bundle or a module file of the one procedures server can export `mcpContent`, a content hook. The hook makes the text blocks of the results of its tools.
  
  - `mergeContent` of `@procedures/mcp-server` joins the hooks of some bundles into one hook. The hook of a bundle with `mcpNamespaces` gets the tools of these namespaces only. The first hook that gives content counts.
  - The dev-tools server gives the joined hook to its MCP host, and `DevToolsHost.content` holds it.
  - Thus the tools of another repository keep the text blocks of their own server, for example the text of web pages in a block of its own.
- Updated dependencies [6fe9235]
  - @procedures/mcp-server@0.71.4
  - @procedures/bundle-mcp@0.71.4
  - @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/pnpm@0.71.4
  - @procedures/compiler@0.71.4

## 0.71.3

### Patch Changes

- @procedures/bundle-mcp@0.71.3
  - @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/mcp-server@0.71.3
  - @procedures/pnpm@0.71.3
  - @procedures/compiler@0.71.3

## 0.71.2

### Patch Changes

- @procedures/bundle-mcp@0.71.2
  - @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/mcp-server@0.71.2
  - @procedures/pnpm@0.71.2
  - @procedures/compiler@0.71.2

## 0.71.1

### Patch Changes

- f3917a4: Six pnpm procedures are tools of the dev-tools MCP server, and a host can run each install under a lease.
  
  - `createPnpmModule({ lease })` of `@procedures/pnpm/module` gives the module of a host with a lease.
  - A lease is a program that starts pnpm, for example after a wait for free memory.
  - The lease is a list of words: the program, then its first arguments. Each word is one argument, and no shell reads them.
  - The lease runs `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.update`. With the lease `["lease", "run", "--"]`, `pnpm.install` starts `lease run -- <pnpm> install`.
  - Without a lease, `createPnpmModule()` gives `pnpmModule`, and each command runs as before.
  - `pnpmInstall`, `pnpmAdd`, `pnpmRemove` and `pnpmUpdate` take the lease as an optional third parameter.
  - `@procedures/bundle-mcp` has `pnpmModule`, and `pnpm` is in `mcpNamespaces`.
  - The new tools are `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.list`, `pnpm.why` and `pnpm.outdated`.
  - `mcpExclude` keeps six pnpm procedures out of the tools: `pnpm.run`, `pnpm.exec`, `pnpm.link`, `pnpm.pack`, `pnpm.update` and `pnpm.store.path`.
  - Each pnpm tool declares the effects `writes: ["fs", "process"]`. Thus a read-only host has none of them. A host with a root of the files refuses each one.
  - `@procedures/mcp-dev-tools` reads the lease from the variable `MCP_PNPM_LEASE`: a JSON array of the program and its first arguments.
  - A value that is not such an array stops the server at the start. Thus a mistake does not start an install with no lease.
  - `McpServerConfig` and `DevToolsHost` have the field `pnpmLease`.
  - The descriptions of the six tools name the dependencies of a project, so the tool search finds them.
  - The server has 123 tools. `tools.snapshot.txt` and the pins of the effects, the schemas, the reach and the search record the six new tools.
  
  This change is a patch, as the rule for 0.x gives for a new feature. It adds tools and removes nothing.
  
  To use the lease, set `MCP_PNPM_LEASE` in the environment of the server. On Windows, give an `.exe` file, or `node` and the script of the lease.
- Updated dependencies [f3917a4]
  - @procedures/pnpm@0.71.1
  - @procedures/bundle-mcp@0.71.1
  - @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/mcp-server@0.71.1
  - @procedures/compiler@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/bundle-mcp@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/mcp-server@0.71.0
  - @procedures/compiler@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/bundle-mcp@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/mcp-server@0.70.11
  - @procedures/compiler@0.70.11

## 0.70.10

### Patch Changes

- Updated dependencies [6bd9498]
  - @procedures/bundle-mcp@0.70.10
  - @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/mcp-server@0.70.10
  - @procedures/compiler@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/bundle-mcp@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/mcp-server@0.70.9
  - @procedures/compiler@0.70.9

## 0.70.8

### Patch Changes

- @procedures/bundle-mcp@0.70.8
  - @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/mcp-server@0.70.8
  - @procedures/compiler@0.70.8

## 0.70.7

### Patch Changes

- @procedures/bundle-mcp@0.70.7
  - @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/mcp-server@0.70.7
  - @procedures/compiler@0.70.7

## 0.70.6

### Patch Changes

- @procedures/bundle-mcp@0.70.6
  - @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/mcp-server@0.70.6
  - @procedures/compiler@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/bundle-mcp@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/mcp-server@0.70.5
  - @procedures/compiler@0.70.5

## 0.70.4

### Patch Changes

- @procedures/bundle-mcp@0.70.4
  - @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/mcp-server@0.70.4
  - @procedures/compiler@0.70.4

## 0.70.3

### Patch Changes

- @procedures/bundle-mcp@0.70.3
  - @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/mcp-server@0.70.3
  - @procedures/compiler@0.70.3

## 0.70.2

### Patch Changes

- @procedures/bundle-mcp@0.70.2
  - @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/mcp-server@0.70.2
  - @procedures/compiler@0.70.2

## 0.70.1

### Patch Changes

- @procedures/bundle-mcp@0.70.1
  - @procedures/client@0.70.1
  - @procedures/fs@0.70.1
  - @procedures/mcp-server@0.70.1
  - @procedures/compiler@0.70.1

## 0.70.0

### Minor Changes

- fcb8e9b: The packages take `@mark1russell7/service` `^0.13.7` in place of `^0.11.0`. Two changes of service come with it:
  
  - `run()` of service starts the OpenTelemetry context with `startNodeContext()` of `@mark1russell7/otel-ts`. The phase `flush the output` stops it. It starts nothing when `otel-ts` is not installed. It starts nothing when a part of the program registered a context first. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, no span leaves the process.
  - The profile `kubernetes()` of service has the phase `flush the output`.
  
  The option `telemetry` of `runProcedureHost()` starts the SDK of the app before `run()`. That SDK registers the context first, so the host does not change.
  
  The optional peer `@mark1russell7/otel-ts` of service is `^0.11.1` or later. Each of these versions needs the OpenTelemetry SDK 3 (`@opentelemetry/sdk-trace` 3, not `@opentelemetry/sdk-trace-base` 2). The optional peer `@mark1russell7/rigor-testkit` of `@procedures/notify` also takes `^0.2.0`.
  
  The version is a MINOR: before 1.0.0, a breaking change raises MINOR. The default of `run()` changes, and the peer range of `otel-ts` gets narrower.
  
  Migration:
  
  - An app that has `@mark1russell7/otel-ts` before `0.11.1` installs `^0.16.1` and the SDK 3 packages of its entries. The README of `otel-ts` gives the packages of each entry.
  - An app that does not want the context of service gives `run: { telemetry: false }` to `runProcedureHost()`, or `telemetry: false` to `run()` of service.
  - An app with its own profile from `kubernetes()` and its own phase `flush the output` removes that phase. Service throws for a second phase of the same name.

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/bundle-mcp@0.70.0
  - @procedures/fs@0.70.0
  - @procedures/mcp-server@0.70.0
  - @procedures/compiler@0.70.0

## 0.69.10

### Patch Changes

- @procedures/bundle-mcp@0.69.10
  - @procedures/client@0.69.10
  - @procedures/fs@0.69.10
  - @procedures/mcp-server@0.69.10
  - @procedures/compiler@0.69.10

## 0.69.9

### Patch Changes

- @procedures/bundle-mcp@0.69.9
  - @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/mcp-server@0.69.9
  - @procedures/compiler@0.69.9

## 0.69.8

### Patch Changes

- @procedures/bundle-mcp@0.69.8
  - @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/mcp-server@0.69.8
  - @procedures/compiler@0.69.8

## 0.69.7

### Patch Changes

- @procedures/bundle-mcp@0.69.7
  - @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/mcp-server@0.69.7
  - @procedures/compiler@0.69.7

## 0.69.6

### Patch Changes

- @procedures/bundle-mcp@0.69.6
  - @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/mcp-server@0.69.6
  - @procedures/compiler@0.69.6

## 0.69.5

### Patch Changes

- @procedures/bundle-mcp@0.69.5
  - @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/mcp-server@0.69.5
  - @procedures/compiler@0.69.5

## 0.69.4

### Patch Changes

- @procedures/bundle-mcp@0.69.4
  - @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/mcp-server@0.69.4
  - @procedures/compiler@0.69.4

## 0.69.3

### Patch Changes

- @procedures/bundle-mcp@0.69.3
  - @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/mcp-server@0.69.3
  - @procedures/compiler@0.69.3

## 0.69.2

### Patch Changes

- @procedures/bundle-mcp@0.69.2
  - @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/mcp-server@0.69.2
  - @procedures/compiler@0.69.2

## 0.69.1

### Patch Changes

- @procedures/bundle-mcp@0.69.1
  - @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/mcp-server@0.69.1
  - @procedures/compiler@0.69.1

## 0.69.0

### Patch Changes

- @procedures/bundle-mcp@0.69.0
  - @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/mcp-server@0.69.0
  - @procedures/compiler@0.69.0

## 0.68.19

### Patch Changes

- @procedures/bundle-mcp@0.68.19
  - @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/mcp-server@0.68.19
  - @procedures/compiler@0.68.19

## 0.68.18

### Patch Changes

- 9323692: The new package @procedures/sink gives the HTTP queries of the OTLP sink as five procedures: sink.slowest, sink.errors, sink.services, sink.trace and sink.stats. Each one reads the network and changes nothing.
  
  bundle-mcp adds the namespace sink to the tools of the MCP server, and mcp-dev-tools records the five tools in its snapshots.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The change adds tools and removes nothing.
- Updated dependencies [9323692]
  - @procedures/bundle-mcp@0.68.18
  - @procedures/client@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/mcp-server@0.68.18
  - @procedures/compiler@0.68.18

## 0.68.17

### Patch Changes

- @procedures/bundle-mcp@0.68.17
  - @procedures/client@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/mcp-server@0.68.17
  - @procedures/compiler@0.68.17

## 0.68.16

### Patch Changes

- @procedures/bundle-mcp@0.68.16
  - @procedures/client@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/mcp-server@0.68.16
  - @procedures/compiler@0.68.16

## 0.68.15

### Patch Changes

- @procedures/bundle-mcp@0.68.15
  - @procedures/client@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/mcp-server@0.68.15
  - @procedures/compiler@0.68.15

## 0.68.14

### Patch Changes

- @procedures/bundle-mcp@0.68.14
  - @procedures/client@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/mcp-server@0.68.14
  - @procedures/compiler@0.68.14

## 0.68.13

### Patch Changes

- @procedures/bundle-mcp@0.68.13
  - @procedures/client@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/mcp-server@0.68.13
  - @procedures/compiler@0.68.13

## 0.68.12

### Patch Changes

- @procedures/bundle-mcp@0.68.12
  - @procedures/client@0.68.12
  - @procedures/fs@0.68.12
  - @procedures/mcp-server@0.68.12
  - @procedures/compiler@0.68.12

## 0.68.11

### Patch Changes

- @procedures/bundle-mcp@0.68.11
  - @procedures/client@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/mcp-server@0.68.11
  - @procedures/compiler@0.68.11

## 0.68.10

### Patch Changes

- @procedures/bundle-mcp@0.68.10
  - @procedures/client@0.68.10
  - @procedures/fs@0.68.10
  - @procedures/mcp-server@0.68.10
  - @procedures/compiler@0.68.10

## 0.68.9

### Patch Changes

- @procedures/bundle-mcp@0.68.9
  - @procedures/client@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/mcp-server@0.68.9
  - @procedures/compiler@0.68.9

## 0.68.8

### Patch Changes

- @procedures/bundle-mcp@0.68.8
  - @procedures/client@0.68.8
  - @procedures/fs@0.68.8
  - @procedures/mcp-server@0.68.8
  - @procedures/compiler@0.68.8

## 0.68.7

### Patch Changes

- @procedures/bundle-mcp@0.68.7
  - @procedures/client@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/mcp-server@0.68.7
  - @procedures/compiler@0.68.7

## 0.68.6

### Patch Changes

- @procedures/bundle-mcp@0.68.6
  - @procedures/client@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/mcp-server@0.68.6
  - @procedures/compiler@0.68.6

## 0.68.5

### Patch Changes

- @procedures/bundle-mcp@0.68.5
  - @procedures/client@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/mcp-server@0.68.5
  - @procedures/compiler@0.68.5

## 0.68.4

### Patch Changes

- @procedures/bundle-mcp@0.68.4
  - @procedures/client@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/mcp-server@0.68.4
  - @procedures/compiler@0.68.4

## 0.68.3

### Patch Changes

- @procedures/bundle-mcp@0.68.3
  - @procedures/client@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/mcp-server@0.68.3
  - @procedures/compiler@0.68.3

## 0.68.2

### Patch Changes

- @procedures/bundle-mcp@0.68.2
  - @procedures/client@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/mcp-server@0.68.2
  - @procedures/compiler@0.68.2

## 0.68.1

### Patch Changes

- @procedures/bundle-mcp@0.68.1
  - @procedures/client@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/mcp-server@0.68.1
  - @procedures/compiler@0.68.1

## 0.68.0

### Patch Changes

- 500a6cf: The MCP server shows nine more tools. `handle.list` and `handle.close` are tools, and seven generated procedures of `@procedures/sqlite` are tools: `sqlite.openDatabase`, `sqlite.userVersion`, `sqlite.schemaVersion`, `sqlite.tableColumns`, `sqlite.addMissingColumns`, `sqlite.checkIntegrity` and `sqlite.checkpoint`. `sqlite.openDatabase` gives a handle, and the other six take it. Each MCP session has its own handles, and the end of the session closes them. `sqlite.clearDatabase` and `sqlite.snapshot` are not tools, because they destroy data.
  
  Each output field of `handle.list` and `handle.close` has a description, and the `handle` field of each handle has a description. The MCP structured output of these tools then describes each field.
  
  `@procedures/sqlite` takes `@mark1russell7/sqlite` `^0.3.11`. The doc comments of the library give a description to each output field of `sqlite.checkIntegrity` and `sqlite.snapshot`.
- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/bundle-mcp@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/mcp-server@0.68.0
  - @procedures/compiler@0.68.0

## 0.67.0

### Patch Changes

- @procedures/bundle-mcp@0.67.0
  - @procedures/client@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/mcp-server@0.67.0
  - @procedures/compiler@0.67.0

## 0.66.0

### Minor Changes

- 030d2e5: Breaking change: `@mark1russell7/service` `^0.11.0` is a peer dependency of `@procedures/peer`, `@procedures/server` and `@procedures/mcp-dev-tools` (CLI-117). Before this version, each of these packages had service `^0.10.0` as a plain dependency.
  
  Each app that uses one of these packages does one step: add `@mark1russell7/service` `^0.11.0` as its own dependency.
  
  ```sh
  pnpm add @mark1russell7/service@^0.11.0
  ```
  
  Service 0.11.0 is a breaking version of service. These types of the public API of the three packages change with it:
  
  - `Lifecycle` has the new member `scope`, the service scope. Code that only reads a lifecycle does not change. Code that makes its own `Lifecycle` object adds `scope`.
  - `RunOptions` has the new option `scope`, the process scope. The option is optional.
  - The context of a `RequestHandler`, and thus of a `FaceHandler` of `@procedures/peer`, is a `MountContext`. In 0.11.0, a `MountContext` extends `Scope`. A handler that only reads `signal` or `life` does not change. Code that calls a handler with its own context gives a scope.
  - A `PhaseContext` is a `Scope`. Its `deadline`, `signal` and `clock` stay. Code that makes its own phase context gives a scope.
  - A `RequestFn` gets a second argument, the scope of the request. A function with one parameter does not change.
  
  The change log of `@mark1russell7/service` 0.11.0 gives each other change of service.
  
  Each version in the range `^0.11.0` exports `IDENTITY_TYPES`, the list of the identity types of service. The new check below reads this list.
  
  Service keeps some state for each copy of the package, keyed by an object. A lifecycle keys its drains, and an HTTP answer keys its owner. The public API of these three packages takes or gives such values. With two copies of service, a builder of one copy does not find the drains of the other copy. The peer gives the app and these packages one copy.
  
  The packages that pass only plain shapes (a clock, a backoff) keep service as a plain dependency. A new check (`scripts/check-identity-peers.ts`) examines each package. It fails when a package passes an identity value of service and service is not its peer.
  
  Notes for the step:
  
  - npm 7 and later and pnpm 8 and later install a missing peer. The step makes the version of service in the app explicit.
  - An app that links service from its own workspace gets the linked copy in these packages too. No other change is necessary.
  - The `npx procedure-server` and `npx mcp-dev-tools` commands work as before: npm installs the peer.

### Patch Changes

- 3761ba1: A bundle or a module file can export `mcpInstructions`: a text for the model, for example the tool to read first. `mergeInstructions` of `@procedures/mcp-server` joins the texts of some bundles. The dev-tools server gives the joined instructions of its bundles and module files to the client at the start of each session. A module file of the tools of another repository thus keeps the instructions of its own server.
- Updated dependencies [3761ba1]
  - @procedures/mcp-server@0.66.0
  - @procedures/bundle-mcp@0.66.0
  - @procedures/client@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/compiler@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [420ebdc]
- Updated dependencies [f1c599f]
  - @procedures/compiler@0.65.0
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/bundle-mcp@0.65.0
  - @procedures/mcp-server@0.65.0

## 0.64.0

### Minor Changes

- 49b516e: The packages use `@mark1russell7/service` 0.10.0 and `@mark1russell7/algebra` 0.9.
  
  This is a breaking change. Before, a timer of service work (a backoff, a retry, a time-out) did not keep a Node process alive. A script ended while such a timer waited. After this change, the process waits for the timer, as it does for `setTimeout`.
  
  - The `realClock` of `@procedures/client` worked this way before. Its timers do not change.
  - The watch timers of service (checks, the watchdog, the sweeps) do not keep a process alive.
  - The heartbeat of the WebSocket client uses `unrefClock` of service. Its timers do not keep a process alive: the socket does.
  - A new end-to-end test runs a command with `main()` of `@procedures/mark` in a script. After the command, no timer keeps the script alive.
  
  Migration: a script that must end before a pending timer of service fires stops its work first. Close each client, host and transport, or abort the call. For a timer that only watches other work, give the service a clock made with `unrefClock` of `@mark1russell7/service/clock`.

### Patch Changes

- 5d5a86b: `MCP_BUNDLES` takes module files next to the bundles: a `file:` URL, an absolute path, or a path that starts with `./` or `../`. The default export of the file is a procedure module. Its `mcpNamespaces`, or else the namespaces of its own procedures, give its tools. Thus a repository outside the monorepo gives its tools to this server, with no second MCP server. The file can use its own copy of `@procedures/client`.
- ce0d511: The dev-tools MCP server forwards the tools of running peers (`MCP_PEERS`, `mark mcp --peers`).
  
  - An entry `name=source` names a peer. A source is the base URL of the procedures of the peer, or its discovery file: a JSON object with `url` or `endpoint`, and `token`.
  - At the start, the server reads the manifest of each peer with `peerModule`, with a time limit of 5 seconds. Each procedure of the peer becomes a tool, and its calls go to the peer.
  - The server reads a discovery file at each call. Thus the calls follow a peer that starts again with a new port and token.
  - A peer that does not answer gives no tools until the next start. The server writes the reason to stderr, and `DevToolsHost.peers` gives the state of each peer.
  - The new exports of `@procedures/mcp-dev-tools` are `parsePeers`, `loadPeers`, `peerAddress`, `readDiscovery`, `DEFAULT_PEER_TIMEOUT_MS` and their types.
  - `peerModule` of `@procedures/client` has the new option `signal` for the read of the manifest.
- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/fs@0.64.0
  - @procedures/mcp-server@0.64.0
  - @procedures/bundle-mcp@0.64.0
  - @procedures/compiler@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/bundle-mcp@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/mcp-server@0.63.0
  - @procedures/compiler@0.63.0

## 0.62.1

### Patch Changes

- 02582c5: The tool search finds synonyms. A thesaurus of the general words of tool operations gives each word of the query its synonyms at half weight. So `remove` finds `delete`, `download` finds `pull`, and the phrase `same time` finds `parallel`.
  
  - Each synonym has its own IDF, so a common synonym does not lower the weight of a rare word of the query.
  - A document scores the best word of each term, so two synonyms in one document do not count two times.
  - The golden set of the dev tools has 20 new held-out queries, written before the first run of the synonyms. On the 48 old queries, hit5 goes from 43 to 48 and hit1 from 39 to 43. On the 20 held-out queries, hit5 goes from 16 to 19 and hit1 from 7 to 15.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The API does not change: `searchDocuments` keeps its signature and only ranks better.
- 365aad4: The tool search (the tool surface). A server with thousands of tools now gives the model three tools in place of each tool.
  
  - `@procedures/client`: the new core procedure `procedure.search` finds the procedures by words. It searches only the procedures that the host exposes. The ranking is BM25 over the key, the tags and the description. The functions `searchDocuments` and `searchWords` give the same ranking to each catalog of tools.
  - `@procedures/mcp-server`: the new option `listing: "search"` of the transport and of `createMcpHost()` lists three tools: `search_tools`, `describe_tool` and `call_tool`. The expose rule and the call policy do not change. The default `"each"` keeps the list of each tool.
  - `@procedures/mcp-dev-tools` and `@procedures/mark`: `MCP_LISTING=search` and `mark mcp --listing search` start the dev-tools server with the search listing.
  
  A list of the three tools is 1410 bytes of JSON. The list of each tool costs about 386 tokens for each tool.
- Updated dependencies [4ce6ac9]
- Updated dependencies [02582c5]
- Updated dependencies [77d07c7]
- Updated dependencies [365aad4]
  - @procedures/compiler@0.62.1
  - @procedures/client@0.62.1
  - @procedures/mcp-server@0.62.1
  - @procedures/bundle-mcp@0.62.1
  - @procedures/fs@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [b7fbc8e]
- Updated dependencies [14f61a7]
- Updated dependencies [b3e65e7]
- Updated dependencies [fdb89bc]
- Updated dependencies [9efdd12]
- Updated dependencies [870f429]
  - @procedures/compiler@0.62.0
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0
  - @procedures/bundle-mcp@0.62.0
  - @procedures/mcp-server@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [56cd2bc]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/compiler@0.61.0
  - @procedures/fs@0.61.0
  - @procedures/mcp-server@0.61.0
  - @procedures/bundle-mcp@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [a87cdda]
- Updated dependencies [663465c]
- Updated dependencies [264e6a1]
- Updated dependencies [11fcffb]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [e8e88ac]
- Updated dependencies [a87cdda]
- Updated dependencies [a6fd4f3]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/mcp-server@0.60.1
  - @procedures/fs@0.60.1
  - @procedures/bundle-mcp@0.60.1
  - @procedures/compiler@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/bundle-mcp@0.60.0
  - @procedures/fs@0.60.0
  - @procedures/mcp-server@0.60.0
  - @procedures/compiler@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [c0ecfe0]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/fs@0.59.1
  - @procedures/bundle-mcp@0.59.1
  - @procedures/mcp-server@0.59.1
  - @procedures/compiler@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/mcp-server@0.59.0
  - @procedures/bundle-mcp@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/compiler@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/bundle-mcp@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/mcp-server@0.58.2
  - @procedures/compiler@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/bundle-mcp@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/mcp-server@0.58.1
  - @procedures/compiler@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/mcp-server@0.58.0
  - @procedures/bundle-mcp@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/compiler@0.58.0

## 0.57.0

### Patch Changes

- @procedures/bundle-mcp@0.57.0
  - @procedures/client@0.57.0
  - @procedures/fs@0.57.0
  - @procedures/mcp-server@0.57.0
  - @procedures/compiler@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/bundle-mcp@0.56.0
  - @procedures/fs@0.56.0
  - @procedures/client@0.56.0
  - @procedures/compiler@0.56.0
  - @procedures/mcp-server@0.56.0

## 0.55.2

### Patch Changes

- @procedures/bundle-mcp@0.55.2
  - @procedures/client@0.55.2
  - @procedures/fs@0.55.2
  - @procedures/mcp-server@0.55.2
  - @procedures/compiler@0.55.2

## 0.55.1

### Patch Changes

- @procedures/bundle-mcp@0.55.1
  - @procedures/client@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/mcp-server@0.55.1
  - @procedures/compiler@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/compiler@0.55.0
  - @procedures/fs@0.55.0
  - @procedures/bundle-mcp@0.55.0
  - @procedures/mcp-server@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/bundle-mcp@0.54.1
  - @procedures/fs@0.54.1
  - @procedures/mcp-server@0.54.1
  - @procedures/compiler@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/bundle-mcp@0.54.0
  - @procedures/fs@0.54.0
  - @procedures/mcp-server@0.54.0
  - @procedures/compiler@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/bundle-mcp@0.53.1
  - @procedures/fs@0.53.1
  - @procedures/mcp-server@0.53.1
  - @procedures/compiler@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
- Updated dependencies [1f638a3]
  - @procedures/client@0.53.0
  - @procedures/mcp-server@0.53.0
  - @procedures/compiler@0.53.0
  - @procedures/bundle-mcp@0.53.0
  - @procedures/fs@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/bundle-mcp@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/mcp-server@0.52.5
  - @procedures/compiler@0.52.5

## 0.52.4

### Patch Changes

- @procedures/bundle-mcp@0.52.4
  - @procedures/client@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/mcp-server@0.52.4
  - @procedures/compiler@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/bundle-mcp@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/mcp-server@0.52.3
  - @procedures/compiler@0.52.3

## 0.52.2

### Patch Changes

- @procedures/bundle-mcp@0.52.2
  - @procedures/client@0.52.2
  - @procedures/fs@0.52.2
  - @procedures/mcp-server@0.52.2
  - @procedures/compiler@0.52.2

## 0.52.1

### Patch Changes

- @procedures/bundle-mcp@0.52.1
  - @procedures/client@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/mcp-server@0.52.1
  - @procedures/compiler@0.52.1

## 0.52.0

### Patch Changes

- @procedures/bundle-mcp@0.52.0
  - @procedures/client@0.52.0
  - @procedures/fs@0.52.0
  - @procedures/mcp-server@0.52.0
  - @procedures/compiler@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/bundle-mcp@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/mcp-server@0.51.0
  - @procedures/compiler@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/bundle-mcp@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/mcp-server@0.50.0
  - @procedures/compiler@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/bundle-mcp@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/mcp-server@0.49.1
  - @procedures/compiler@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/bundle-mcp@0.49.0
  - @procedures/fs@0.49.0
  - @procedures/mcp-server@0.49.0
  - @procedures/compiler@0.49.0

## 0.48.2

### Patch Changes

- 4d29bc3: The bin `mcp-dev-tools` is `dist/bin.js`, built from `src/bin.ts`. The command does not change.
- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/bundle-mcp@0.48.2
  - @procedures/fs@0.48.2
  - @procedures/mcp-server@0.48.2
  - @procedures/compiler@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/bundle-mcp@0.48.1
  - @procedures/fs@0.48.1
  - @procedures/mcp-server@0.48.1
  - @procedures/compiler@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/compiler@0.48.0
  - @procedures/fs@0.48.0
  - @procedures/mcp-server@0.48.0
  - @procedures/bundle-mcp@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/bundle-mcp@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/mcp-server@0.47.2
  - @procedures/compiler@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/bundle-mcp@0.47.1
  - @procedures/fs@0.47.1
  - @procedures/mcp-server@0.47.1
  - @procedures/compiler@0.47.1

## 0.47.0

### Patch Changes

- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0
  - @procedures/compiler@0.47.0
  - @procedures/fs@0.47.0
  - @procedures/mcp-server@0.47.0
  - @procedures/bundle-mcp@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/compiler@0.46.0
  - @procedures/bundle-mcp@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/mcp-server@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/mcp-server@0.45.0
  - @procedures/compiler@0.45.0
  - @procedures/bundle-mcp@0.45.0
  - @procedures/fs@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/mcp-server@0.44.0
  - @procedures/compiler@0.44.0
  - @procedures/bundle-mcp@0.44.0
  - @procedures/fs@0.44.0

## 0.43.0

### Patch Changes

- @procedures/bundle-mcp@0.43.0
  - @procedures/client@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/mcp-server@0.43.0
  - @procedures/compiler@0.43.0

## 0.42.0

### Minor Changes

- e4cb0cf: The release train: the ranges of @mark1russell7/algebra, @mark1russell7/service change to a version outside the old range.

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/bundle-mcp@0.42.0
  - @procedures/fs@0.42.0
  - @procedures/mcp-server@0.42.0
  - @procedures/compiler@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/bundle-mcp@0.41.1
  - @procedures/fs@0.41.1
  - @procedures/mcp-server@0.41.1
  - @procedures/compiler@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/mcp-server@0.41.0
  - @procedures/compiler@0.41.0
  - @procedures/bundle-mcp@0.41.0
  - @procedures/fs@0.41.0

## 0.40.0

### Patch Changes

- @procedures/bundle-mcp@0.40.0
  - @procedures/client@0.40.0
  - @procedures/fs@0.40.0
  - @procedures/mcp-server@0.40.0
  - @procedures/compiler@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/mcp-server@0.39.0
  - @procedures/bundle-mcp@0.39.0
  - @procedures/fs@0.39.0
  - @procedures/compiler@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/mcp-server@0.38.0
  - @procedures/bundle-mcp@0.38.0
  - @procedures/fs@0.38.0
  - @procedures/compiler@0.38.0

## 0.37.0

### Patch Changes

- @procedures/bundle-mcp@0.37.0
  - @procedures/client@0.37.0
  - @procedures/fs@0.37.0
  - @procedures/mcp-server@0.37.0
  - @procedures/compiler@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/bundle-mcp@0.36.0
  - @procedures/fs@0.36.0
  - @procedures/mcp-server@0.36.0
  - @procedures/compiler@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/mcp-server@0.35.1
  - @procedures/bundle-mcp@0.35.1
  - @procedures/compiler@0.35.1
  - @procedures/fs@0.35.1

## 0.35.0

### Patch Changes

- @procedures/bundle-mcp@0.35.0
  - @procedures/client@0.35.0
  - @procedures/fs@0.35.0
  - @procedures/mcp-server@0.35.0
  - @procedures/compiler@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
- Updated dependencies [67a53ea]
  - @procedures/client@0.34.0
  - @procedures/fs@0.34.0
  - @procedures/mcp-server@0.34.0
  - @procedures/compiler@0.34.0
  - @procedures/bundle-mcp@0.34.0

## 0.33.0

### Patch Changes

- @procedures/bundle-mcp@0.33.0
  - @procedures/client@0.33.0
  - @procedures/fs@0.33.0
  - @procedures/mcp-server@0.33.0
  - @procedures/compiler@0.33.0

## 0.32.0

### Patch Changes

- @procedures/bundle-mcp@0.32.0
  - @procedures/client@0.32.0
  - @procedures/fs@0.32.0
  - @procedures/mcp-server@0.32.0
  - @procedures/compiler@0.32.0

## 0.31.0

### Patch Changes

- @procedures/bundle-mcp@0.31.0
  - @procedures/client@0.31.0
  - @procedures/fs@0.31.0
  - @procedures/mcp-server@0.31.0
  - @procedures/compiler@0.31.0

## 0.30.0

### Patch Changes

- @procedures/bundle-mcp@0.30.0
  - @procedures/client@0.30.0
  - @procedures/fs@0.30.0
  - @procedures/mcp-server@0.30.0
  - @procedures/compiler@0.30.0

## 0.29.0

### Patch Changes

- @procedures/bundle-mcp@0.29.0
  - @procedures/client@0.29.0
  - @procedures/fs@0.29.0
  - @procedures/mcp-server@0.29.0
  - @procedures/compiler@0.29.0

## 0.28.1

### Patch Changes

- 2572f41: The MCP face stays on its listener through the drain (roadmap CLI-74).
  
  PATCH: a fix with no API change.
  
  - Before, the mount of the MCP face stopped at the stage `stop intake`. On the listener of a procedures host, the listener closed, and each request got its plain 503. Thus the answer of an elicitation and a cancel did not reach a call in progress.
  - Now the handler of `mcpFace()` and `McpHost.handleHttp` have `until: "close transports"`, as a `RequestHandler` of `@mark1russell7/service/http`. The procedures host gives the `until` of the handler of each face to its mount.
  - During the drain, the answer of an elicitation, a cancel and a ping reach the session. A new session and a new GET stream get the 503 of the face. A new tool call gets `UNAVAILABLE` from the server.
  - The face ends the SSE stream of a cancelled call. The SDK sends no answer to a cancel, so that stream held the drain of the listener until its deadline.
  - Mount `host.handleHttp` itself, for example `listener.mount(host.handleHttp)`. A function that wraps it loses `until`. The dev-tools server mounts it in this way.
  - A change you can see: during a drain, a listener with the MCP face answers a new connection with 503 and `Retry-After` until the stage `close transports`. Before, the listener closed at the stage `stop intake`.
  - Note on the stop time: the cap of the drain does not change, and a stream of the face does not hold the drain past its deadline. A listener with the MCP face now answers a new connection with 503 until the stage `close transports`, and does not refuse it. The test `mcp-stop.test.ts` of `@procedures/peer` measures each stop on the fake clock.
- 21dc858: Fixes for the security findings of the second code audit (roadmap O55).
  
  PATCH: bug fixes and additive options. Each fix refuses only an input that the documentation does not give. A caller that uses the documented behavior sees no change. A request to a loopback, private or link-local host still works, with a deprecation notice. Version 0.29.0 refuses it.
  
  - `procedure.delete` and `procedure.define` of `@procedures/client` obey the expose rule of the host, as `procedure.get` does (R17). `procedure.delete` does not find a hidden procedure, and `procedure.define` refuses to replace one with `NOT_EXPOSED`. A new procedure at a free path stays possible, as before. Before, a caller could remove or replace a hidden procedure that the host defined.
  - The task store of `@procedures/mcp-server` keeps a task without a session (stdio, an SDK transport) apart from the HTTP sessions, both ways. Before, each HTTP session could list, read and cancel such a task.
  - `restic.run` of `@procedures/restic` refuses each input that lets the caller choose a program for restic to start: `--from-password-command`, `--password-command2`, an extended option that sets `sftp.command`, `sftp.args`, `rclone.program` or `rclone.args` (each spelling), an sftp or rclone repository whose host or remote starts with `-`, and a positional argument that starts with `-` after a last flag without a value. Before, only `--password-command` was refused.
  - `@procedures/http` exports `createHostFetch(options)`: a `fetch` for GET requests through the host policy, with the options of `createHttpModule()`. It also exports `httpSettings(options)`. The deprecated option `warnOnRefusal` keeps a refused host working: the process gets one `DeprecationWarning`, and the request goes through the global `fetch`.
  - `weather.forecast` of `@procedures/weather` sends its request through `createHostFetch()` with `warnOnRefusal`. A `baseUrl` on a loopback, private or link-local address still works, with the warning `PROCEDURES_WEATHER_PRIVATE_HOST`. `createWeatherModule({ fetch })` gives another `fetch`, for a server of the host on such an address.
  - `@procedures/geo` and `@procedures/ics` add `createGeoModule({ fetch })` and `createIcsModule({ fetch })`. Their default stays the global `fetch`, because their roots run in a browser. A refusal of the host policy keeps its code and its reason. The refusal of `ics.fetch` does not name the feed address.
  - `@procedures/bundle-assistant` exports `mcpHostModules`: the modules of `geo` and `ics` with `createHostFetch()` and `warnOnRefusal`. A refused host gets the warning `PROCEDURES_GEO_PRIVATE_HOST` or `PROCEDURES_ICS_PRIVATE_HOST`. The bundle keeps the default modules, so `mark` and the site load it next to `geo` and `ics` as before.
  - The dev-tools server of `@procedures/mcp-dev-tools` gives the `mcpHostModules` of each bundle to `createRegistry()` before the bundles. In one call, the first module of a name counts. Thus `geo.geocode`, `geo.route`, `weather.forecast` and `ics.fetch` of the dev-tools server go through the default host policy.
  
  A host that sends `weather.forecast`, or the bundle's `geo` tools, to a server on a private address can remove the warning now. It gives a `fetch` that allows the server: `createWeatherModule({ fetch: createHostFetch({ allow: ["10.0.0.5:8080"] }) })`. This `fetch` refuses each other private host now, as 0.29.0 does by default.
- Updated dependencies [345c740]
- Updated dependencies [2572f41]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/mcp-server@0.28.1
  - @procedures/bundle-mcp@0.28.1
  - @procedures/fs@0.28.1
  - @procedures/compiler@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/bundle-mcp@0.28.0
  - @procedures/fs@0.28.0
  - @procedures/mcp-server@0.28.0
  - @procedures/compiler@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/bundle-mcp@0.27.8
  - @procedures/fs@0.27.8
  - @procedures/mcp-server@0.27.8
  - @procedures/compiler@0.27.8

## 0.27.7

### Patch Changes

- Updated dependencies [72718d7]
  - @procedures/mcp-server@0.27.7
  - @procedures/bundle-mcp@0.27.7
  - @procedures/client@0.27.7
  - @procedures/fs@0.27.7
  - @procedures/compiler@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/bundle-mcp@0.27.6
  - @procedures/fs@0.27.6
  - @procedures/mcp-server@0.27.6
  - @procedures/compiler@0.27.6

## 0.27.5

### Patch Changes

- Updated dependencies [2daba21]
  - @procedures/fs@0.27.5
  - @procedures/bundle-mcp@0.27.5
  - @procedures/client@0.27.5
  - @procedures/mcp-server@0.27.5
  - @procedures/compiler@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/mcp-server@0.27.4
  - @procedures/bundle-mcp@0.27.4
  - @procedures/fs@0.27.4
  - @procedures/compiler@0.27.4

## 0.27.3

### Patch Changes

- Updated dependencies [194cdfb]
  - @procedures/fs@0.27.3
  - @procedures/bundle-mcp@0.27.3
  - @procedures/client@0.27.3
  - @procedures/mcp-server@0.27.3
  - @procedures/compiler@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/bundle-mcp@0.27.2
  - @procedures/fs@0.27.2
  - @procedures/mcp-server@0.27.2
  - @procedures/compiler@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/compiler@0.27.1
  - @procedures/bundle-mcp@0.27.1
  - @procedures/fs@0.27.1
  - @procedures/mcp-server@0.27.1

## 0.27.0

### Minor Changes

- 7eac8b5: Each request of each face has one check of its Host header, one check of its origin and one check of its credentials (CLI-2b). Before, the MCP HTTP face compared the token itself, next to the token check of the server. The peer also kept its own token, host and origin functions.
  
  MINOR: a breaking change before 1.0. Some refusals of the MCP HTTP face change, and some options of the MCP face stop with an error (decision D13).
  
  Added:
  
  - `ProcedureServer.admission(credentials)` admits a network request one time. It uses the request hook (`principalOf`), the token check and the authenticate function. It gives the admitted credentials and the principal, or `UNAUTHORIZED` with a message.
  - A call with the admitted credentials gets the principal and the narrowing of the admission. The server does not do its checks again for it. A copy of the admitted credentials goes through the checks.
  - The optional method `admission()` of `RequestHandler`, and the type `Admission`. The handler of a face of `createProcedureHost()` gives `admission()`.
  
  Changed:
  
  - The MCP HTTP face admits each HTTP request one time with `admission()` of its server. This applies to `initialize`, a tool call, the GET stream and the DELETE of a session.
  - Each tool call of the request uses the admitted credentials.
  - A request that the request hook refuses gets 401 with `WWW-Authenticate` at once. Before, such a client opened a session and listed the tools. Only each tool call got `UNAUTHORIZED`.
  - The request hook operates for each HTTP request of the MCP face, also for a request without a tool call. A tool call adds no operation of the hook.
  - On the MCP HTTP face, the request hook and the authenticate function operate one time for each HTTP request. Their request has an empty method, the id `admission`, no payload and no metadata. Thus a hook must not use the method, the payload or the transport of the request.
  - `admits()` and `identify()` give the same shape of request, with the ids `connection` and `identify`. The doc comments of `PrincipalOf` and `authenticate` tell this.
  - An error of the request hook gives 401 with `UNAUTHORIZED`, as before. The code of the error, for example `UNAVAILABLE`, and its retry flag are not in the answer.
  - A refusal of the token stays 401 with `UNAUTHORIZED`, the same message and the same `WWW-Authenticate` header.
  - The token of `faces.http` of `createMcpHost()` becomes the token of the policy. The server checks it. Two different tokens in the policy and in `faces.http` stop the host with an error.
  - `McpServerTransport` refuses `httpOptions.token` with an error at `start()`. Give the token to the server.
  - `mcpFace({ token })` with a token that is not the token of the policy stops the factory with an error.
  - `mcpFace()` stops with an error for a handler without `admission()` when the policy has a token or a request hook. Thus no request gets to the tools without a check.
  - `guardMcpRequest` does only the browser checks. The option `token` is removed from `McpRequestGuardOptions`.
  - `guardMcpRequest` has no point of creation. Thus the first call with a `token` option throws a `TypeError` that names the migration. Each later call with it gives a refusal with the status 500 and the same message, without an error. Each request stays refused, and the log of the app gets one error.
  - `McpGuardResult.status` can also be 500, with the code `INTERNAL_ERROR`. Before, it was only 401, 403, 405 or 415. A caller that switches on `status` must handle 500.
  - The MCP face takes `browser.allowedOrigins` of the policy as it is: a list, `"*"` or a function. Before, the face took only a list, and it ignored `"*"` and a function.
  - With `"*"`, the MCP face sends no CORS header, as the HTTP face. A request with a cookie still needs a named origin (CSRF).
  - A server with a request hook trusts the cookies of each request by default (`ambientCredentials: "always"`). On such a server, `"*"` permits no other origin, also for a request without a cookie.
  - The peer has no request checks of its own. Its origin rule (a loopback origin, or an origin of the list) is data for the browser checks of the core. The internal file `peer/security.ts` is removed. It was not an export.
  
  Deprecated:
  
  - `HttpTransportOptions.token` of `@procedures/mcp-server`. Give the token in the policy: `policy.token` of `createMcpHost()`, or `hostPolicy({ token })`.
  - `McpFaceOptions.token`. Give the token only in the policy of the host.
  
  Migration:
  
  - A host with `faces: { http: { token } }`: no change. To prepare for the removal, move the token to `policy: { token }`.
  - A caller of `new McpServerTransport(server, { httpOptions: { token } })`: give the token to the server, `new ProcedureServer({ token })`. Remove `token` from `httpOptions`.
  - A caller of `guardMcpRequest(req, { token })` for a listener of its own: remove `token`. Then admit each request with `server.admission(credentials)`, and refuse it with 401 when `ok` is false. Until you do this, the first request throws a `TypeError`, and each later request gets 500.
  - A caller of `mcpFace({ token })`: remove `token`, and give it in `hostPolicy({ token })`.
  - A face of your own that gives `mcpFace()` a handler of its own: give the handler `admission: (credentials) => server.admission(credentials)`.
  - An MCP client that a request hook refuses gets 401 at `initialize`. Give it valid credentials for each HTTP request.
  - The site: no change. It has no MCP host, and it used no function of `peer/security.ts`.
  - An app: no change. Its dev host has only the HTTP and WebSocket faces of `createProcedureHost()`. Each request of these faces had one check before.
  - An app: its `mcpFace()` on the procedures host uses a session hook for each HTTP request. In the accounts mode, a request without a session gets `ANONYMOUS`. Thus an MCP client without a session gets no 401 at `initialize`.
  - An app: in the mode `on` (`AUTH_MODE=on`), a request without a tenant token gets 401 at `initialize`. Before, the client opened a session and listed the tools, and each tool call got `UNAUTHORIZED`.
  - An app: accounts that are not ready (the error `UNAVAILABLE` of the hook) give 401 at `initialize`, with `WWW-Authenticate: Bearer`. Before, `initialize` passed, and each tool call got `UNAUTHORIZED`. An MCP client can start its OAuth discovery on this 401.
  - An app: outside the accounts mode, the policy has `allowedOrigins: "*"`. The MCP face takes it, as the HTTP face does. A request with a cookie still needs a named origin. With the default `ambientCredentials: "always"` of its request hook, `"*"` permits no other origin.
  - An app: to keep only the own origin on the MCP face, give `mcpFace({ allowedOrigins: [] })`. Its MCP host over stdio has no change.
  - An app: no change. Its procedures host has only the HTTP face, and its MCP host has only stdio and SDK faces.
  - `mark mcp --http --token` and `@procedures/mcp-dev-tools`: no change for a client. The token is the token of the server, and the server checks each HTTP request one time.

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/mcp-server@0.27.0
  - @procedures/bundle-mcp@0.27.0
  - @procedures/fs@0.27.0
  - @procedures/compiler@0.27.0

## 0.26.2

### Patch Changes

- @procedures/bundle-mcp@0.26.2
  - @procedures/client@0.26.2
  - @procedures/fs@0.26.2
  - @procedures/mcp-server@0.26.2
  - @procedures/compiler@0.26.2

## 0.26.1

### Patch Changes

- @procedures/bundle-mcp@0.26.1
  - @procedures/client@0.26.1
  - @procedures/fs@0.26.1
  - @procedures/mcp-server@0.26.1
  - @procedures/compiler@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/compiler@0.26.0
  - @procedures/bundle-mcp@0.26.0
  - @procedures/fs@0.26.0
  - @procedures/mcp-server@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [1d66fae]
- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/mcp-server@0.25.0
  - @procedures/client@0.25.0
  - @procedures/compiler@0.25.0
  - @procedures/bundle-mcp@0.25.0
  - @procedures/fs@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/mcp-server@0.24.1
  - @procedures/bundle-mcp@0.24.1
  - @procedures/fs@0.24.1
  - @procedures/compiler@0.24.1

## 0.24.0

### Patch Changes

- @procedures/bundle-mcp@0.24.0
  - @procedures/client@0.24.0
  - @procedures/fs@0.24.0
  - @procedures/mcp-server@0.24.0
  - @procedures/compiler@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/mcp-server@0.23.0
  - @procedures/client@0.23.0
  - @procedures/bundle-mcp@0.23.0
  - @procedures/fs@0.23.0
  - @procedures/compiler@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/bundle-mcp@0.22.1
  - @procedures/fs@0.22.1
  - @procedures/mcp-server@0.22.1
  - @procedures/compiler@0.22.1

## 0.22.0

### Minor Changes

- 25822ee: The Streamable HTTP face of an MCP host keeps at most 256 sessions by default, and a task store keeps at most 1000 tasks (CLI-51). Before, the sessions had no limit by default. Thus one client could increase the memory of the host without a limit.
  
  MINOR: a breaking change before 1.0. A new default limit changes a behavior that callers rely on (decision D13).
  
  Changed:
  
  - The default of `maxSessions` is 256, not `Infinity`. This default applies to `faces.http` of `createMcpHost()`, to `mcpFace()` and to `mark mcp --http`. `MCP_HTTP_LIMITS.maxSessions` is 256.
  - A new session above the limit closes the session that was idle longest. When each session is busy, the new session gets 503 with a `Retry-After` header, as before with a limit.
  - Each live client of the MCP SDK keeps its GET stream open, so the limit does not close its session. Thus the limit is much more than the clients of one host. Each live session also holds a socket, and 256 is much less than the usual limit of 1024 open files of a process.
  - `maxSessions: Infinity` stays valid. It turns the limit off.
  
  Added:
  
  - The option `maxStored` of `McpTaskStore`, and of `tasks` of `createMcpHost()` and `mcpFace()`. It is the most tasks that the store keeps for all the sessions together. The default is 1000 (`MCP_TASK_LIMITS.maxStored`). Before, only the limit of 100 tasks for each session bounded the store.
  - A new task removes the oldest task of its own session that ended. The store can be full, and the session can have no task that ended. Then the request of the new task gets the error `-32600` with the code `TASKS_FULL`. The store keeps nothing of that task. Thus a client cannot remove the results of another session. `maxStored: Infinity` turns the limit off.
  - The flag `--max-sessions <n>` of `mark mcp`, and the variable `MCP_HTTP_MAX_SESSIONS` of `@procedures/mcp-dev-tools`. They set `maxSessions` of the HTTP face. `Infinity` turns the limit off.
  
  Migration:
  
  - A host with more than 256 clients at one time: give a larger `maxSessions`, or `maxSessions: Infinity` for no limit. Give it in `faces.http` of `createMcpHost()`, in `mcpFace()`, or with `mark mcp --http <port> --max-sessions <n>`.
  - A host that keeps more than 1000 tasks: give a larger `maxStored`, or `maxStored: Infinity`, in `tasks` of the host or in `new McpTaskStore()`.
  - The site and an app: no change. They have no MCP host.
  - An app: no change. Its `mcpFace()` on the procedures host gets the limit of 256 sessions, and its MCP host over stdio has no HTTP face. To keep no limit, give `mcpFace({ maxSessions: Infinity })`.
  - An app: no change. Its MCP host has only stdio and SDK faces, and it has no tasks.
  - polite-crawler-mcp: no change for the sessions, because it sets `maxSessions: 32`. Its `McpTaskStore` gets the limit of 1000 stored tasks. Before, 32 sessions of 100 tasks bounded the store at 3200 tasks. To keep that bound, give `new McpTaskStore({ maxStored: 3200 })`.
  - polite-crawler-mcp also gives the deprecated option `mount: true`, which has no effect. Remove it when it moves to the new range.

### Patch Changes

- Updated dependencies [25822ee]
  - @procedures/mcp-server@0.22.0
  - @procedures/bundle-mcp@0.22.0
  - @procedures/client@0.22.0
  - @procedures/fs@0.22.0
  - @procedures/compiler@0.22.0

## 0.21.0

### Patch Changes

- @procedures/bundle-mcp@0.21.0
  - @procedures/client@0.21.0
  - @procedures/fs@0.21.0
  - @procedures/mcp-server@0.21.0
  - @procedures/compiler@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/bundle-mcp@0.20.0
  - @procedures/fs@0.20.0
  - @procedures/mcp-server@0.20.0
  - @procedures/compiler@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/mcp-server@0.19.0
  - @procedures/bundle-mcp@0.19.0
  - @procedures/fs@0.19.0
  - @procedures/compiler@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/bundle-mcp@0.18.1
  - @procedures/fs@0.18.1
  - @procedures/mcp-server@0.18.1
  - @procedures/compiler@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/bundle-mcp@0.18.0
  - @procedures/fs@0.18.0
  - @procedures/mcp-server@0.18.0
  - @procedures/compiler@0.18.0

## 0.17.4

### Patch Changes

- @procedures/bundle-mcp@0.17.4
  - @procedures/client@0.17.4
  - @procedures/fs@0.17.4
  - @procedures/mcp-server@0.17.4
  - @procedures/compiler@0.17.4

## 0.17.3

### Patch Changes

- @procedures/bundle-mcp@0.17.3
  - @procedures/client@0.17.3
  - @procedures/fs@0.17.3
  - @procedures/mcp-server@0.17.3
  - @procedures/compiler@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
- Updated dependencies [571dad1]
  - @procedures/client@0.17.2
  - @procedures/mcp-server@0.17.2
  - @procedures/bundle-mcp@0.17.2
  - @procedures/fs@0.17.2
  - @procedures/compiler@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/bundle-mcp@0.17.1
  - @procedures/fs@0.17.1
  - @procedures/mcp-server@0.17.1
  - @procedures/compiler@0.17.1

## 0.17.0

### Minor Changes

- 5fbc976: The Streamable HTTP face of an MCP host has no listener of its own (CLI-11, step 2). The runner of the process owns the port, the stop in stages and the exit.
  
  MINOR: a breaking change before 1.0. Version 0.14.x deprecated each part that this release removes (decision D13).
  
  Removed:
  
  - The options `port`, `host` and `server` of `HttpTransportOptions`, and the function `listen()` of `McpHttpTransport`. The endpoint answers only through its handler: `McpHost.handleHttp`, `McpServerTransport.handleHttp` or the face of `mcpFace()`. A request of another path gets false from the handler, and the listener answers it.
  - `McpServerTransportState.url` of an HTTP face is the path of the endpoint (`/mcp`), not a URL. The owner of the listener knows the address.
  - `startDevToolsServer()` of `@procedures/mcp-dev-tools`. Use `runDevToolsServer()`, which runs the server under `run()` of `@mark1russell7/service`.
  
  The option `mount` has no effect now, because the endpoint is always mounted. It stays one more release as a deprecated option, so code that followed the migration of 0.14.x compiles.
  
  Migration:
  
  - A host with `faces.http: { port, host }`: give `faces.http: {}`. Mount `host.handleHttp` on a listener, for example an `httpTransport` of `@mark1russell7/service/http`, and declare the listener and the host on a service (`host.declare(svc)`). The README of `@procedures/mcp-server` has the example.
  - A caller of `startDevToolsServer()`: call `runDevToolsServer(config)`.
  - Apps: no change. One app mounts `mcpFace()` on its procedures host, and its stdio MCP host and the host of another app use stdio and SDK faces.

### Patch Changes

- Updated dependencies [5fbc976]
  - @procedures/mcp-server@0.17.0
  - @procedures/bundle-mcp@0.17.0
  - @procedures/client@0.17.0
  - @procedures/fs@0.17.0
  - @procedures/compiler@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/bundle-mcp@0.16.0
  - @procedures/fs@0.16.0
  - @procedures/mcp-server@0.16.0
  - @procedures/compiler@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/mcp-server@0.15.1
  - @procedures/bundle-mcp@0.15.1
  - @procedures/fs@0.15.1
  - @procedures/compiler@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/bundle-mcp@0.15.0
  - @procedures/fs@0.15.0
  - @procedures/mcp-server@0.15.0
  - @procedures/compiler@0.15.0

## 0.14.1

### Patch Changes

- a96c870: The MCP hosts run under `run()` of `@mark1russell7/service` (CLI-11, step 1).
  
  - `McpHost.declare(svc)` gives an MCP host to a service. The server of the host is a transport part, and each storage is a dependency. A host with a stdio face declares the trigger `stdin-close`. Then the runner starts the host and stops it in stages.
  - `McpHost.handleHttp(req, res)` answers for the Streamable HTTP face with `mount: true`. Mount it on a listener, for example an `httpTransport` of `@mark1russell7/service/http`.
  - `runDevToolsServer()` of `@procedures/mcp-dev-tools` runs the dev-tools server under `run()`. Over stdio, the profile is `ephemeral`, and the end of the input stops the server. With HTTP, the profile is `localDev`, and a listener of the service answers at `/mcp`. `dist/server.js` and `mark mcp` use it.
  
  PATCH: each change adds a function or an option, and the old ones still operate.
  
  Deprecated, and the next MINOR removes them (decision D13):
  
  - The listener of the Streamable HTTP face: the options `port`, `host` and `server` of `HttpTransportOptions`, and `McpHttpTransport.listen()`. Give `mount: true`, and mount `McpHost.handleHttp` on a listener of the service.
  - `startDevToolsServer()` of `@procedures/mcp-dev-tools`. Use `runDevToolsServer()`.
  
  Migration for the next MINOR: the site uses none of them. One app uses none of them. Another app mounts `mcpFace()` on its host, and its stdio host keeps `createMcpHost()` with `stdio`: no change. A third app uses `createMcpHost()` with stdio and SDK faces: no change. A host with `faces.http: { port }` moves to `faces.http: { mount: true }` and a listener of the service.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [5efe2d2]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
- Updated dependencies [a96c870]
  - @procedures/mcp-server@0.14.1
  - @procedures/client@0.14.1
  - @procedures/compiler@0.14.1
  - @procedures/bundle-mcp@0.14.1
  - @procedures/fs@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/mcp-server@0.14.0
  - @procedures/bundle-mcp@0.14.0
  - @procedures/fs@0.14.0
  - @procedures/compiler@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/bundle-mcp@0.13.2
  - @procedures/fs@0.13.2
  - @procedures/mcp-server@0.13.2
  - @procedures/compiler@0.13.2

## 0.13.1

### Patch Changes

- @procedures/bundle-mcp@0.13.1
  - @procedures/client@0.13.1
  - @procedures/fs@0.13.1
  - @procedures/mcp-server@0.13.1
  - @procedures/compiler@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/bundle-mcp@0.13.0
  - @procedures/fs@0.13.0
  - @procedures/mcp-server@0.13.0
  - @procedures/compiler@0.13.0

## 0.12.2

### Patch Changes

- @procedures/bundle-mcp@0.12.2
  - @procedures/client@0.12.2
  - @procedures/fs@0.12.2
  - @procedures/mcp-server@0.12.2
  - @procedures/compiler@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/bundle-mcp@0.12.1
  - @procedures/fs@0.12.1
  - @procedures/mcp-server@0.12.1
  - @procedures/compiler@0.12.1

## 0.12.0

### Patch Changes

- @procedures/bundle-mcp@0.12.0
  - @procedures/client@0.12.0
  - @procedures/fs@0.12.0
  - @procedures/mcp-server@0.12.0
  - @procedures/compiler@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/mcp-server@0.11.0
  - @procedures/client@0.11.0
  - @procedures/bundle-mcp@0.11.0
  - @procedures/fs@0.11.0
  - @procedures/compiler@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/bundle-mcp@0.10.0
  - @procedures/fs@0.10.0
  - @procedures/mcp-server@0.10.0
  - @procedures/compiler@0.10.0

## 0.9.2

### Patch Changes

- @procedures/bundle-mcp@0.9.2
  - @procedures/client@0.9.2
  - @procedures/fs@0.9.2
  - @procedures/mcp-server@0.9.2
  - @procedures/compiler@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/mcp-server@0.9.1
  - @procedures/fs@0.9.1
  - @procedures/bundle-mcp@0.9.1
  - @procedures/compiler@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/bundle-mcp@0.9.0
  - @procedures/fs@0.9.0
  - @procedures/mcp-server@0.9.0
  - @procedures/compiler@0.9.0

## 0.8.1

### Patch Changes

- 2523b1b: One MCP host factory, `createMcpHost()`, and the questions of a procedure to the person at the caller (CLI-10, CLI-12). PATCH: new exports and new optional options before 1.0.0. The old exports and their behavior stay.
  
  - `@procedures/mcp-server`: `createMcpHost(options)` builds the registry (or the modules), the tool surface, the read-only narrowing, the host policy, the `ProcedureServer` and one `McpServerTransport` for each face (stdio, Streamable HTTP, SDK transports). The stdio face stops the host when its input ends, and `host.closed` resolves. `mcp.serve` and the dev-tools server use the factory. Thus `mcp.serve` gets its options from `hostPolicy()`, and it takes `readOnly` and `instructions`.
  - `@procedures/client`: `ctx.elicit` asks the person at the caller for input or a confirmation. The helpers `elicitInput()` and `elicitConfirmation()` give the action `unavailable` with a reason when no one can answer. `elicitWithPolicy()` adds the consents of the operator (`operatorConsent`), and `ask: false` turns the questions off. The operator answers only when the face cannot ask. A failed question of a face that can ask (a timeout, a lost connection) gives `unavailable`, and an abort gives `cancel`. `ServerRequest` and `InvokeOptions` get `elicit` and `progress`.
  - `@procedures/client`: `ctx.progress` tells the caller the progress of the call of the host. `metadata.untrusted` declares the output fields with text from outside the host, and `metadata.title` gives the title of a tool. `metadata.toolHints` can make a tool look more dangerous than its effects (`readOnlyHint: false`, `idempotentHint: false`, `destructiveHint: true`, `openWorldHint: true`). The registry refuses each other value, and `toolHintsOf()` gives the hints with the override.
  - `@procedures/mcp-server`: `McpServerTransport` answers `ctx.elicit` with MCP elicitation (form and URL), over stdio and Streamable HTTP. It sends `ctx.progress` as `notifications/progress`, and it gives the instructions of the server. An untrusted field goes in envelopes with a random id, and its text cannot close its envelope. The option `content` can give other text blocks for a result. The option `json: "compact"` gives the JSON of the default blocks on one line. The option `toolName` gives the name of each tool, so a server that moves to the host keeps its tool names. A call finds its procedure by the tool, not by the decoded name. Each tool call over Streamable HTTP carries the credentials of its HTTP request, so the request hook `principalOf` and the token check of the server apply to it. A server that reads cookies gets the CSRF rule on this face too.
  - `@procedures/mcp`: a tool gets `title` from `metadata.title`. In the output schema, each untrusted field is a string.
  - `@procedures/mcp-dev-tools`: `createDevToolsHost()` gives the MCP host as `mcp`. `dist/server.js` ends its process when the client closes the input of stdio. The tool list stays the same.
- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/mcp-server@0.8.1
  - @procedures/bundle-mcp@0.8.1
  - @procedures/fs@0.8.1
  - @procedures/compiler@0.8.1

## 0.8.0

### Minor Changes

- 3f376af: The root of the files confines each procedure, not only `fs.*` (roadmap R33). `mark --fs-root`, `procedure-server --fs-root` and `MCP_FS_ROOT` start `confineToRoot()` of `@procedures/fs`. Each procedure keeps its paths in the root, or the host refuses it with `FORBIDDEN` and the reason `outside-root`.
  
  This change is breaking under a root. The hosts refuse procedures that they ran before: `git.*`, `pnpm.*`, `docker.run`, `docker.build`, `docker.compose.*`, a call of `shell.run`, and each procedure that reaches files without `metadata.fsRoot`. `lib.scan` of a workspace outside the root gives `FORBIDDEN`, not a warning. Without a root, nothing changes. The list of the MCP tools does not change.

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/fs@0.8.0
  - @procedures/bundle-mcp@0.8.0
  - @procedures/mcp-server@0.8.0
  - @procedures/compiler@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/bundle-mcp@0.7.0
  - @procedures/fs@0.7.0
  - @procedures/mcp-server@0.7.0
  - @procedures/compiler@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [72a8c65]
  - @procedures/bundle-mcp@0.6.0
  - @procedures/client@0.6.0
  - @procedures/fs@0.6.0
  - @procedures/mcp-server@0.6.0
  - @procedures/compiler@0.6.0

## 0.5.0

### Minor Changes

- a47bee6: The hosts can confine the file procedures to a root (roadmap R33).
  
  - `confineFsProcedures(registry, root)` of `@procedures/fs` replaces the handler of each `fs.*` procedure of a registry with the handler of `createFsModule({ root })`. It adds no procedure. A nested `fs.*` call of another procedure is confined too. The root must be a folder that exists.
  - `mark --fs-root <folder>` confines the `fs.*` procedures of each mode and host of `mark`: a command, the REPL, `--server`, `serve` and `mcp`. Give the flag before the command.
  - A `mark` command uses a CLI server only when the server has the same root. The lockfile of `@procedures/peer` has the new field `fsRoot`, and `findServer()` compares it.
  - `procedure-server --fs-root <folder>` and `mark serve --fs-root <folder>` confine the procedures of the server.
  - The MCP server reads `MCP_FS_ROOT`, and `mark mcp` has the flag `--fs-root`. `fs` is not a tool namespace, so the tools do not change.
  - A path outside the root gives `FORBIDDEN` with the reason `outside-root`. A procedure that reads files with `node:fs`, or that starts a program, is not confined.
  - `@procedures/lib/cli-flags` has the global flags `--fs-root` and `--events`, and the field `repeatable`.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/fs@0.5.0
  - @procedures/bundle-mcp@0.5.0
  - @procedures/mcp-server@0.5.0
  - @procedures/compiler@0.5.0

## 0.4.0

### Minor Changes

- cc3f5f6: Breaking change of the MCP tool names: the tools `db.query`, `db.execute`, `db.tables` and `db.schema` change to `sqlite.query`, `sqlite.execute`, `sqlite.tables` and `sqlite.schema`. A client or a stored program that calls a `db.*` tool must use the new name. The number of tools stays 91.
  
  `mcpNamespaces` has `sqlite` and not `db`, so the deprecated `db.*` aliases of `@procedures/sqlite` are not tools. `mcpExclude` has `sqlite.transaction`, `sqlite.migrate` and `sqlite.backup`. The bundle also registers the module of `@procedures/dag` (`dag.traverse`), but `dag` is not a tool namespace.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [cc3f5f6]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/bundle-mcp@0.4.0
  - @procedures/mcp-server@0.4.0
  - @procedures/compiler@0.4.0

## 0.3.0

### Minor Changes

- 29a7b29: Outputs of the compiler (roadmap R23). `toMermaid()`, `diagramProgram()` and the procedure `program.diagram` draw a program as a Mermaid flowchart from its IR: the steps of a chain in order, the fork and the join of `client.parallel`, the decision of `client.conditional`, the `try` part and the `error` arrow of `client.tryCatch`, the loop of `client.map` and `client.reduce`, the stop arrows of `client.and` and `client.or`, and a dotted arrow from each name to each `$ref` that reads it. Dynamic and deferred calls have their own class, and `mermaidText()` writes each unsafe character as an entity code, so no label can break the syntax. `explainProgram()` and the procedure `program.explain` give the effects of a program, each call with its declared effects and the answer of `explainInvocation()` under the capability (the capability of the caller when the input has none), the diagnostics and a short summary. `toOpenRpc()` and the procedure `sdk.openrpc` write the manifest as an OpenRPC 1.3 document, with the effects as `x-effects`. `toTypeScriptSdk()` and the procedure `sdk.typescript` write a typed TypeScript SDK: an input type and an output type for each procedure, and `createSdk(client)` with `sdk.<namespace>.<name>(input)` methods. A test type-checks the SDK of the core procedures. `sdk` is not an MCP tool namespace. In `@procedures/mcp`, the description of a tool for a defined procedure with `inferredEffects` gets a sentence such as "It reads fs and changes store." (`toolDescription()`). The MCP server of `@procedures/mcp-dev-tools` has the tools `program.diagram` and `program.explain` (67 tools).
- c66f0c4: Twelve new `docker.*` tools of roadmap R41: `compose.build`, `compose.logs`, `compose.ps`, `compose.restart`, `images`, `inspect`, `network.create`, `network.list`, `network.remove`, `tag`, `volume.create` and `volume.list`. The MCP server has 79 tools. `docker.prune`, `docker.push` and `docker.volume.remove` are not tools: the first one deletes in bulk, the second one can carry an image out, and the third one deletes the data of a volume.
- 1779d96: The pure transforms of `@procedures/json` are MCP tools (roadmap R39): `json.query`, `json.patch`, `json.diff`, `json.merge`, `json.validate`, `yaml.parse` and `yaml.stringify`. A program that Claude runs through `client.chain` can use them in its steps. The MCP server has 86 tools. `@procedures/http` is not a tool namespace, because a request can carry data out.
- 3d24d5b: MCP over Streamable HTTP (roadmap R26), the HTTP transport of the current MCP specification. `McpServerTransport` takes `transport: "http"` and `httpOptions` (port, host, path, token, allowed origins, or an HTTP server of its own). Each client gets a session with an MCP server of its own, and so gets the progress of a tool call and the `list_changed` notifications. The endpoint listens on loopback by default, refuses a web page of another host or origin, and with a token refuses a request without the token. `mark mcp --http <port> [--host <host>] [--token <token>]` (or `MCP_HTTP_PORT`, `MCP_HTTP_HOST`, `MCP_HTTP_TOKEN`) serves the dev tools over it. Before, the package had only stdio, and its SSE transport only threw.
- 956e88b: One manifest type (roadmap R17). `describeRegistry(registry, { expose })` and `describeProcedure` (exported as `describeProcedureEntry`) describe each procedure: the path, the description, the tags, the effects, the JSON Schemas of the input and the output, the calls, an unbounded stream, the command-line metadata, and a hash of the manifest (`procedures.manifest/1`). The new procedure `procedure.manifest` gives it, and it is an MCP tool of the dev tools (63 tools). `procedure.get` gives the JSON Schemas and the effects. The context of a handler has the expose rule of its host (`ctx.expose`), and `procedure.get`, `procedure.list`, `procedure.manifest`, `procedure.export`, `client.lookup`, `mcp.list-tools`, `manifest.generate` and `_discovery.announce` show only the exposed procedures: before, an MCP tool could list the procedures that the host hides. `_discovery.announce` gives the JSON Schemas, and `manifest.generate`, `getProcedureInfos` and the manifest of `mark` use the one description.
- f5ed492: The check before the run in the hosts (roadmap R22). `programCheckInterceptor()` of `@procedures/compiler` checks the program of each call to a data-driven procedure before the first step. When the check finds an error, no step starts, so a refusal in step 3 comes before the write of step 1. The MCP server of `@procedures/mcp-dev-tools` uses it (`MCP_PROGRAM_CHECK=false` turns it off). `bundle-mcp` and `bundle-dev` have the compiler module, so Claude gets the tools `program.check` and `program.compile` (65 tools), and `mark program check` works.
- 5b7b673: Five new tools of roadmap R44: `db.tables`, `db.schema`, `lib.graph`, `mongo.documents.distinct` and `mongo.documents.explain`. They change nothing. The MCP server has 91 tools. `mongo.watch`, `mongo.documents.bulk`, `db.transaction`, `db.migrate` and `db.backup` are not tools: the first one is a stream without an end, and the others change data in bulk or change the database file.

### Patch Changes

- fb30718: Typed durations (roadmap R11). This change breaks the API. Each public option that is a time takes a `Duration` of `@mark1russell7/quantity`, made with `ms()`, `seconds()`, `minutes()` or `hours()` of `@procedures/client`. A plain number is a type error, and at run time the option throws a `TypeError` that names it. This covers the timeouts and `resilience()`, the retry delays, the cache, the circuit breaker, the rate limit, the HTTP, WebSocket and mock transports, the WebSocket server heartbeat, `timeoutInterceptor({ limit })` (was `ms`), `hostPolicy({ timeout })` (was `timeoutMs`), the idempotency cache (`ttl`, was `ttlMs`), `ApiStorage`, `HybridStorage`, the synced registry and `connect()` of the peer. The per-call overrides in a context (`timeout`, `retry.delay`, `cache.ttl`) and the `route()` overrides (`timeout.overall`, was `timeout.ms`) take durations too. The wire and the inputs of procedures keep milliseconds.
  
  Migration: `createOverallTimeoutMiddleware({ overall: 5000 })` becomes `createOverallTimeoutMiddleware({ overall: seconds(5) })`.
- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [29a7b29]
- Updated dependencies [9bc2ddb]
- Updated dependencies [a70d445]
- Updated dependencies [c66f0c4]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [1779d96]
- Updated dependencies [3d24d5b]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [f5ed492]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [5b7b673]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/compiler@0.3.0
  - @procedures/bundle-mcp@0.3.0
  - @procedures/mcp-server@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/mcp-server@0.2.3
  - @procedures/bundle-mcp@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/bundle-mcp@0.2.2
  - @procedures/mcp-server@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/bundle-mcp@0.2.1
  - @procedures/mcp-server@0.2.1

## 0.2.0

### Minor Changes

- 0cf4bea: **Invocation capabilities** (packages/documentation/CAPABILITIES-2026-10.md, the guide is client/docs/CAPABILITIES.md). Each call operates with a capability: a clearance, permitted effects and a deadline. A nested call gets the same capability or a narrower one.
  
  - Procedures declare `metadata.effects` (`reads`, `writes`, `destructive`, `idempotent`). Each procedure of these packages declares them.
  - `hostPolicy({ capability, readOnly, clearanceOrder, resources, admitItem })`, and `new Client({ capability })`. A refused call gives `FORBIDDEN` (HTTP 403) with a reason.
  - `ctx.capability` and `ctx.resources` are new required fields of `ProcedureContext`. A test that makes a context by hand adds `capability: {}` and `resources: {}`.
  - An application gives its clearance and resource types by augmenting `Register`.
  - The timeout interceptor sets the deadline of the capability, and a remote call sends the remaining time.
  - The MCP tools have hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) from the effects. `mark mcp --read-only` (or `MCP_READ_ONLY=1`) serves only the tools that change nothing.
  - **Breaking:** `git.remote` only reads the URL. `git.remote.set` sets it (before: `git.remote` with `url`).

### Patch Changes

- Updated dependencies [0cf4bea]
- Updated dependencies [44d3e30]
- Updated dependencies [76d0d64]
  - @procedures/client@0.2.0
  - @procedures/bundle-mcp@0.2.0
  - @procedures/mcp-server@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
