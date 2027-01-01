/**
 * bundle-mcp - the tools that Claude gets from the dev-tools MCP server
 *
 * Importing a client package registers its procedures. The MCP server exposes only the
 * namespaces in `mcpNamespaces`. Claude has fs.* and git.* through its own shell, so they are not
 * tools. Six pnpm.* procedures are tools: a host can give them a lease, so that each install
 * waits for free memory before it starts.
 *
 * shell.*, fs.* and git.* are registered all the same: docker.* runs its commands through
 * shell.run, and lib.* reads files and the repository (client-lib registers client-fs and
 * client-git). They are not tools. A code procedure calls them only when its `metadata.calls`
 * names them, and a data-driven procedure (client.chain, eval, a procedure that procedure.define
 * made) cannot call them: the server lets such a procedure call only the exposed procedures.
 * snapshot.*, s3.* and test.* are not in the bundle: snapshot.restore and s3.delete change data,
 * and vitest.* runs the tests. See documentation/BUGS-2026-07.md (H18) and
 * ARCHITECTURE-PROPOSALS-2026-10.md (P2).
 *
 * tools.snapshot.txt in impl-mcp-dev pins the result: a test compares the server's tools with it.
 *
 * This file has no side effects: the dev-tools server builds its own registry from
 * `bundleMcpModules`. `register.ts` registers the same modules in the global registry.
 */

import { definePackage, clientModule, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import libModule from "@procedures/lib/module";
import dagModule from "@procedures/dag/module";
import procedureModule from "@procedures/procedure/module";
import compilerModule from "@procedures/compiler/module";
import { proceduresWithoutText } from "@procedures/compiler";
import jsonModule from "@procedures/json/module";
import cueModule, { cueManifest } from "@procedures/cue/module";
import dockerModule from "@procedures/docker/module";
import mongoModule from "@procedures/mongo/module";
import pnpmModule from "@procedures/pnpm/module";
import sinkModule from "@procedures/sink/module";
import sqliteModule from "@procedures/sqlite/module";
import vitestModule from "@procedures/vitest/module";
import workflowModule from "@procedures/workflow/module";
import { pnpmExclude } from "./pnpm-exclude.js";

/**
 * The modules of the bundle, for `createRegistry()`. The modules that they require (the file,
 * repository and shell procedures) come with them. Importing this file registers nothing.
 */
export const bundleMcpModules: readonly ProcedureModule[] = [
  // The control flow: the tool surface has the client namespace
  clientModule,
  // Core orchestration
  libModule,
  // dag.traverse: registered, but `dag` is not a tool namespace (it calls lib.scan of libModule)
  dagModule,
  procedureModule,
  // program.check, compile, diagram and explain: Claude examines a program before it runs it (roadmap R22, R23).
  // The module also registers sdk.openrpc and sdk.typescript, but sdk is not in mcpNamespaces.
  compilerModule,
  // json.* and yaml.*: pure transforms of data, also for the steps of a program (roadmap R39)
  jsonModule,
  cueModule,
  // Infrastructure
  dockerModule,
  // pnpm.*: the dependencies of a project. A host with a lease puts createPnpmModule({ lease }) before the bundle.
  pnpmModule,
  // Databases
  mongoModule,
  sqliteModule,
  // Telemetry: sink.* reads the OTLP sink on the loopback address, and changes nothing
  sinkModule,
  // Testing
  vitestModule,
  // workflow.*: the operations of the workflow builder on a document. They store nothing, and their catalog is the tool list.
  workflowModule,
];

const bundleMcpPackage: PackageDefinition = definePackage("@procedures/bundle-mcp", [], bundleMcpModules);

/** The bundle as one module: no procedures of its own, and the modules above as requirements. */
export const bundleMcpModule: ProcedureModule = bundleMcpPackage.module;

export default bundleMcpModule;

/**
 * The namespaces (first path segments) of the procedures that the MCP server gives to Claude as tools.
 * `cli` is not one: `cli.run` runs any `mark` command, also `shell exec`, so it would give back what
 * the list keeps out (deep dive CLI-5, TRN-2). `db` is not one: version 0.4.0 renamed the
 * procedures of `@procedures/sqlite` to `sqlite.*`, and 0.6.0 removed the old names. `dag` is not one: `dag.traverse` runs refs, and a tool list does not need it.
 * `handle` is one: `sqlite.openDatabase` gives a handle, `handle.list` gives the open handles of the
 * session, and `handle.close` closes one. The end of a session closes its handles.
 * `sink` is one: its tools read the OTLP sink on the loopback address, and they change nothing.
 * `pnpm` is one: `pnpm.install`, `pnpm.add` and `pnpm.remove` change the dependencies of a project, and
 * `pnpm.list`, `pnpm.why` and `pnpm.outdated` read them. A host with a lease runs each change under the lease.
 * `workflow` is one: each operation of the workflow builder on a document is a tool (`workflow.create`, one tool for each
 * entry of `OPERATIONS` of `@mark1russell7/workflow`, `workflow.outputChoices` and `workflow.check`). No tool stores anything.
 * Its catalog is the list of the tools of the call. The parity test of impl-mcp-dev holds each operation as a tool.
 */
export const mcpNamespaces: readonly string[] = [
  "client",
  "cue",
  "docker",
  "handle",
  "json",
  "lib",
  "logs",
  "mongo",
  "pnpm",
  "procedure",
  "program",
  "sink",
  "sqlite",
  "vitest",
  "workflow",
  "yaml",
];

/**
 * Procedures of the exposed namespaces that are not tools all the same:
 * - `vitest.watch` starts a long-running process. `vitest.stop` and `vitest.list` manage these
 *   processes. A tool call does not leave a process running, so the three stay out (deep dive WRP-4);
 * - `docker.prune` deletes in bulk, `docker.volume.remove` deletes the data of a volume, and
 *   `docker.push` can carry an image out to any registry (roadmap R41);
 * - `mongo.watch` is a stream without an end, `mongo.documents.bulk` and `sqlite.transaction`
 *   change data in bulk, and `sqlite.migrate` and `sqlite.backup` change or copy the database
 *   file (roadmap R44). `mongo.collections.moveSequence` is a step of an operator with all processes stopped;
 * - `sqlite.clearDatabase` drops each table of a database, `sqlite.snapshot` replaces the file
 *   at its path, and `sqlite.quarantine` moves the file into a quarantine folder.
 *   `sqlite.ensureProjection` drops the tables of a projection with an old version;
 * - `sqlite.listRecoveries`, `sqlite.sqliteFault`, `sqlite.checkIntegrityInBackground`,
 *   `sqlite.hasNoopCheckpoint`, `sqlite.statementFacts`, `sqlite.tableSpecs.*` and `sqlite.warning.isSqliteWarning` read only, and `sqlite.setAutocheckpoint`
 *   changes one setting of an open connection. They stay out until a separate change adds them to the
 *   pins of the tool list. `sqlite.checkDatabases`, `sqlite.databaseFacts` and `sqlite.databaseNames` read the
 *   databases of a folder, and `sqlite.copyDatabases` writes copies of them, as `sqlite.backup` does. They stay out
 *   for the same reason. The other generated procedures of `@mark1russell7/sqlite` are tools.
 *   `sqlite.startCheckpointWorker` starts a thread, so it and `sqlite.checkpointWorker.*` stay out, as `vitest.watch` does;
 * - `procedure.store`, `load`, `sync`, `remote` and `register` are in `@procedures/store`
 *   (roadmap 3.2). The bundle does not import that package, so the MCP server does not have them.
 *   The names stay here: if a host adds the package, they stay out of the tools. They work only on
 *   a registry that has a store, and `procedure.register` with no store declares a procedure
 *   with no handler (deep dive CORE-16, DATA-10).
 * - `pnpm.run` and `pnpm.exec` start any script of a package and any program of the dependencies.
 *   `pnpm.link` changes the links of a project, also the global links. `pnpm.pack` writes a
 *   tarball and starts the pack scripts of the package. `pnpm.update` changes many versions of the
 *   lockfile in one call, and with `latest` also the ranges of each `package.json`.
 *   `pnpm.store.path` gives the path of the store for a snapshot or a restore, and no tool uses it.
 * - `sink.traceql`, `sink.stitchedTrace`, `sink.profiles`, `sink.flame`, `sink.flameSpans`, `sink.traceShape`, `sink.traceShapeRatchet`, `sink.alerts`,
 *   `sink.serviceGraph` and `sink.chartEvents` read the sink and change nothing. They stay out of the tools until a separate change adds them to the pins of the tool list,
 *   the schemas and the listing cost.
 * - `sink.coverage`, `sink.coverageFloors`, `sink.cardinality`, `sink.exemplars` and `sink.retiredServices` also read the sink only.
 *   They stay out of the tools for the same reason. `sink.logsPage` and `sink.tracesPage` do too: a model reads `sink.logs` and `sink.traces`.
 * - `sink.addNote`, `sink.changeNote` and `sink.deleteNote` write the notes of the sink, and `sink.retireService` writes a
 *   retire record. `sink.addSilence` and `sink.endSilence` write the silences of its alerts. The `sink` tools only read.
 * - `json.mergeThreeWay` joins two changes of one value for a program that has the three values. An agent seldom has them, and
 *   each tool has a cost in the list that the model reads.
 * - The generated procedures of `@mark1russell7/cue` (`cueManifest`) with a field that has no
 *   description (`proceduresWithoutText` of `@procedures/compiler`). A tool shows the description of
 *   each field to the model, and the home gives these descriptions in its doc comments. When the
 *   home gives the text of each field of a procedure, the procedure becomes a tool, and the pins of
 *   impl-mcp-dev take it. At this time, 14 of them are tools next to the five hand-written ones.
 */
export const mcpExclude: readonly string[] = [
  "json.mergeThreeWay",
  "docker.prune",
  "docker.push",
  "docker.volume.remove",
  "sqlite.backup",
  "sqlite.migrate",
  "sqlite.transaction",
  "sqlite.clearDatabase",
  "sqlite.snapshot",
  "sqlite.quarantine",
  "sqlite.ensureProjection",
  "sqlite.listRecoveries",
  "sqlite.sqliteFault",
  "sqlite.checkIntegrityInBackground",
  "sqlite.hasNoopCheckpoint",
  "sqlite.setAutocheckpoint",
  "sqlite.statementFacts",
  "sqlite.tableSpecs.compareRows",
  "sqlite.tableSpecs.specProblems",
  "sqlite.tableSpecs.tableKey",
  "sqlite.tableSpecs.tableProblems",
  "sqlite.tableSpecs.tableSql",
  "sqlite.tableSpecs.tableText",
  "sqlite.warning.isSqliteWarning",
  "sqlite.checkDatabases",
  "sqlite.copyDatabases",
  "sqlite.databaseFacts",
  "sqlite.databaseNames",
  "sqlite.startCheckpointWorker",
  "sqlite.checkpointWorker.pause",
  "sqlite.checkpointWorker.resume",
  "sqlite.checkpointWorker.round",
  "sqlite.checkpointWorker.startLog",
  "mongo.collections.moveSequence",
  "mongo.documents.bulk",
  "mongo.watch",
  "vitest.watch",
  "vitest.stop",
  "vitest.list",
  "procedure.store",
  "procedure.load",
  "procedure.sync",
  "procedure.remote",
  "procedure.register",
  ...pnpmExclude,
  "sink.traceql",
  "sink.stitchedTrace",
  "sink.profiles",
  "sink.flame",
  "sink.flameSpans",
  "sink.traceShape",
  "sink.traceShapeRatchet",
  "sink.alerts",
  "sink.serviceGraph",
  "sink.chartEvents",
  "sink.addNote",
  "sink.changeNote",
  "sink.deleteNote",
  "sink.coverage",
  "sink.coverageFloors",
  "sink.cardinality",
  "sink.exemplars",
  "sink.retiredServices",
  "sink.retireService",
  "sink.addSilence",
  "sink.endSilence",
  "sink.logsPage",
  "sink.tracesPage",
  ...proceduresWithoutText(cueManifest),
];

/**
 * This function registers the procedures of @procedures/bundle-mcp, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */
export const registerBundleMcpProcedures: PackageDefinition["register"] = bundleMcpPackage.register;
