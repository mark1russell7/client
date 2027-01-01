# @procedures/bundle-mcp

[![npm](https://img.shields.io/npm/v/@procedures/bundle-mcp?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/bundle-mcp)

```sh
npm install @procedures/bundle-mcp
```

`bundle-mcp` sets the tools that Claude gets from the MCP server (`impl-mcp-dev`). It imports the procedure packages, and it exports two lists that select the tools.

## The tools

`src/register.ts` exports these lists:

- `mcpNamespaces`: the namespaces whose procedures are tools. At this time: `client`, `cue`, `docker`, `handle`, `json`, `lib`, `logs`, `mongo`, `pnpm`, `procedure`, `program`, `sink`, `sqlite`, `vitest`, `workflow` and `yaml`.
- `mcpExclude`: procedures of those namespaces that are not tools.
  - `vitest.watch`, `vitest.stop` and `vitest.list` manage processes that live longer than a tool call.
  - `docker.prune` deletes in bulk, and `docker.volume.remove` deletes the data of a volume. `docker.push` can carry an image out to any registry.
  - `json.mergeThreeWay` joins two changes of one value for a program that has the three values. An agent seldom has them.
  - `mongo.watch` is a stream without an end. `mongo.documents.bulk` and `sqlite.transaction` change data in bulk. `mongo.collections.moveSequence` is a step of an operator with all processes stopped. `sqlite.migrate` and `sqlite.backup` change or copy the database file.
  - `sqlite.clearDatabase` drops each table of a database. `sqlite.snapshot` replaces the file at its path. `sqlite.ensureProjection` drops the tables of a projection with an old version.
  - `sqlite.listRecoveries`, `sqlite.sqliteFault`, `sqlite.checkDatabases`, `sqlite.databaseFacts` and `sqlite.databaseNames` only read, and `sqlite.copyDatabases` writes copies of databases. They stay out until a separate change adds them to the pins of the tool list.
  - `sqlite.startCheckpointWorker` starts a thread that lives longer than a tool call. The procedures `sqlite.checkpointWorker.*` work on that thread only.
  - `procedure.store`, `procedure.load`, `procedure.sync`, `procedure.remote` and `procedure.register` need a procedure store, and the MCP server has none.
  - `pnpm.run` and `pnpm.exec` start any script of a package and any program of the dependencies. `pnpm.link` changes the links of a project, also the global links.
  - `pnpm.pack` writes a tarball and starts the pack scripts of the package. `pnpm.update` changes many versions of the lockfile in one call.
  - `pnpm.store.path` gives the path of the store for a snapshot or a restore, and no tool uses it.

The result is 154 tools (December 2026):

| Namespace | Tools |
|---|---|
| `client` | 16: the control-flow procedures (`chain`, `parallel`, `conditional`, `tryCatch`, `map`, `reduce`, `and`, `or`) and `all`, `any`, `none`, `not`, `identity`, `constant`, `throw`, `trace` |
| `cue` | 19: `add`, `generate`, `init`, `remove`, `validate`, and the generated `cueEvalArgs`, `cueFileOf`, `cueFiles`, `dependenciesJsonText`, `featureToFieldName`, `generateFiles`, `generateTsconfigFiles`, `gitignoreText`, `mergePackageJson`, `presetFeatures`, `readFeatures`, `resolveFeatures`, `tsconfigPresetOf`, `tsconfigPresetPath`. These write nothing. A generated procedure of `@mark1russell7/cue` becomes a tool when each of its fields has a description (`proceduresWithoutText()` of `@procedures/compiler`). |
| `docker` | 22: `build`, `compose.build`, `compose.down`, `compose.logs`, `compose.ps`, `compose.restart`, `compose.up`, `exec`, `images`, `inspect`, `logs`, `network.create`, `network.list`, `network.remove`, `ps`, `pull`, `rm`, `run`, `stop`, `tag`, `volume.create`, `volume.list` |
| `handle` | 2: `list`, `close`. A handle is an object that a tool opened, for example a database. The end of the session closes its handles. |
| `json` | 5: `diff`, `merge`, `patch`, `query`, `validate`. They are pure. |
| `lib` | 6: `audit`, `graph`, `importCycles`, `new`, `rename`, `scan` |
| `logs` | 2: `query`, `store` |
| `mongo` | 18: the `collections`, `database`, `documents` and `indexes` procedures, with `documents.distinct` and `documents.explain` |
| `pnpm` | 6: `install`, `add` and `remove` change the dependencies of a project, and `list`, `why` and `outdated` read them. A host can put each change under a lease. |
| `procedure` | 8: `define`, `delete`, `export`, `get`, `list`, `manifest`, `new`, `search` |
| `program` | 4: `check`, `compile`, `diagram`, `explain`. They examine a program before it starts. The program stays data. |
| `sink` | 15: `errors`, `events`, `links`, `logql`, `logs`, `metrics`, `names`, `points`, `promql`, `services`, `slo`, `slowest`, `stats`, `trace`, `traces`. They read the OTLP sink on the loopback address (`@procedures/sink`), and they change nothing. |
| `sqlite` | 11: `execute`, `query`, `schema`, `tables`, and the generated `openDatabase`, `userVersion`, `schemaVersion`, `tableColumns`, `addMissingColumns`, `checkIntegrity`, `checkpoint`. `openDatabase` gives a handle, and the others take it. |
| `vitest` | 2: `coverage`, `run` |
| `workflow` | 16: `create`, `check`, `outputChoices`, and one tool for each operation of the table `OPERATIONS` of `@mark1russell7/workflow` (`addJob`, `setNeed`, `addStep` and the others). `outputChoices` gives the values that `takeOutput` can write at a path. No tool stores anything. |
| `yaml` | 2: `parse`, `stringify`. They are pure. |

`packages/impl-mcp-dev/tools.snapshot.txt` has the exact list. A test of `impl-mcp-dev` starts the real server and compares its tools with the list. The site shows the list too: <https://mark1russell7.github.io/client/claude/>.

## What stays out

- `shell.*` is registered, because `docker.*` and other wrappers start programs through `shell.run`. It is not a tool.
- `cli.run` starts any `mark` command, `shell exec` too. Thus `cli` is not in the list.
- `fs.*` and `git.*` are not tools: Claude Code has its own tools for files and git.
- `snapshot.*` and `s3.*` are not in the bundle: `snapshot.restore` and `s3.delete` change data.
- `sdk.openrpc` and `sdk.typescript` of the compiler module are registered, but `sdk` is not a tool namespace. They write an OpenRPC document and a TypeScript SDK, and `mark sdk openrpc` gives them.
- `db` is not a tool namespace. In version 0.4.0, the SQLite procedures changed their namespace from `db` to `sqlite`, and 0.6.0 removed the old names. A client that used the tool `db.query` uses `sqlite.query`.
- `dag` is not a tool namespace. `dag.traverse` is registered, because the bundle has the module of `client-dag`.

A data-driven procedure (`client.chain`, `client.eval`, a procedure of `procedure.define`) can use only the exposed procedures. Thus `client.chain` cannot reach `shell.exec`. A procedure of code still uses its dependencies: `docker.run` uses `shell.run`.

## The lease of the pnpm tools

An install uses much memory. On a computer that many sessions share, each install waits for free memory before it starts. A lease does that: it is a program that starts pnpm when the memory is free.

- The lease is data: the program and its first arguments, as a list of words. No shell reads them.
- `createPnpmModule({ lease })` of `@procedures/pnpm/module` gives the module with a lease. A host puts it before the bundle in `createRegistry()`, where the first module of a name counts.
- The lease starts pnpm for `pnpm.install`, `pnpm.add` and `pnpm.remove`. `pnpm.list`, `pnpm.why` and `pnpm.outdated` start pnpm with no lease.
- The dev-tools server reads the lease from the variable `MCP_PNPM_LEASE`. Without a lease, each tool starts pnpm directly.

## The bundle of only pnpm

The entry `@procedures/bundle-mcp/pnpm` is a second bundle with the pnpm module and no other. Its `mcpNamespaces` is `["pnpm"]`. Its `mcpExclude` is the list of the `pnpm.*` exclusions of the full bundle: the two bundles share the file `src/pnpm-exclude.ts`, so they cannot differ. Start the dev-tools server with `MCP_BUNDLES=@procedures/bundle-mcp/pnpm` to get the six pnpm tools and no other. At start, its host holds approximately 114 MB of resident memory, against approximately 205 MB for the full bundle. The README of `@procedures/mcp-dev-tools` has the measure.

## The packages of the bundle

`register.ts` imports `client-lib`, `client-dag`, `client-procedure`, `compiler`, `client-cue`, `client-docker`, `client-pnpm`, `client-mongo`, `sink`, `client-sqlite`, `client-vitest` and `workflow`. Their dependencies register `shell.*`, `fs.*` and `git.*`. `client-lib` also registers `ecosystem.procedures`, and `client-dag` registers `dag.traverse`. These procedures are registered but are not tools.

## Use

The MCP server imports `@procedures/bundle-mcp/register.js`. That import registers the procedures and gives the two lists. The root import `@procedures/bundle-mcp` registers nothing.

```typescript
import { mcpNamespaces, mcpExclude } from "@procedures/bundle-mcp/register.js";

const exposed = (path: string[]): boolean =>
  mcpNamespaces.includes(path[0] ?? "") && !mcpExclude.includes(path.join("."));
```

To change the tools, change the lists and `tools.snapshot.txt` in one commit. The test fails when the two do not agree.

## Related packages

- `impl-mcp-dev`: the MCP server that uses this bundle.
- `client-mcp`: the MCP transport of the procedure server.
- `bundle-dev`: the bundle for development work.
