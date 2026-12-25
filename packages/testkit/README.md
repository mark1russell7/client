# @procedures/testkit

[![npm](https://img.shields.io/npm/v/@procedures/testkit?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/testkit)

The functions of [`@mark1russell7/rigor-testkit`](https://www.npmjs.com/package/@mark1russell7/rigor-testkit) as procedures: the reads of code blocks and imports of a Markdown example. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/testkit @procedures/client
```

A host registers the procedures with `createRegistry(testkitModule)`, or with `import "@procedures/testkit/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 73 procedures in the namespace `testkit`: 2 of the root entry of the library, and the others of its 11 other entries.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

The procedures of the root entry have no effects.

`testkitManifest` gives the names, the schemas and the effects of each procedure.

## The procedures of the other entries

A procedure of an entry has the name of the entry in its path, for example `testkit.stop.countStops`. When two entries export one function, one of them has the procedure.

| Entry | Namespace | Procedures |
| --- | --- | --- |
| `./behavior` | `testkit.behavior` | `behaviorCheck`, `behaviorDigest`, `behaviorDraws`, `behaviorForm`, `compareDigests` |
| `./child` | `testkit.child` | `portOfText` |
| `./http` | `testkit.http` | `checkScriptedReply`, `checkScriptedServer`, `checkWebSocketHandshake`, `checkWebSocketRoutes`, `checkWebSocketStep`, `connectionsOf`, `messagesOf`, `webSocketAccept` |
| `./outcome-pins` | `testkit.outcomePins` | `holdOutcomePins`, `measuredHolds`, `pinHolds`, `pinProblemText`, `pinProblems`, `pinSetProblems`, `pinsFromRuns`, `pinsOf` |
| `./process-starts` | `testkit.processStarts` | `budgetOf`, `commandName`, `lineCommandName`, `parseStartBudgets`, `ranInFull`, `startBudgetBreak`, `startKey`, `startsIn`, `startsReport` |
| `./rigs` | `testkit.rigs` | `checkRigBaseline`, `checkRigSource`, `compareCoverage`, `gateFiles`, `gateProblems`, `joinRigs`, `mapRules`, `passesPathFilter`, `rigBaseline`, `rigCoverage`, `rigMatrix`, `rigPaths`, `rigPlan`, `rigProblems`, `sharedWordProblems`, `traitRules`, `workflowsStartedBy` |
| `./stop` | `testkit.stop` | `countStops`, `parseProgress`, `runToStop`, `stopOccurred`, `stopOrderOf` |
| `./test-cpu` | `testkit.testCpu` | `cpuReport`, `cpuVerdicts`, `wallReport`, `wallVerdicts` |
| `./test-inputs` | `testkit.testInputs` | `pathFromRoot`, `testInputsSettings`, `writeTestInputs` |
| `./test-plan` | `testkit.testPlan` | `caseShare`, `joinSeconds`, `parseShard`, `planTests`, `playwrightArgs`, `playwrightSeconds`, `reachOf`, `reachedTests`, `slowestShare`, `vitestSeconds` |
| `./tls` | `testkit.tls` | `checkTestCertificateOptions` |

These procedures use the host. Each other procedure of an entry has no effect:

| Procedure | Reads | Writes |
| --- | --- | --- |
| `testkit.stop.countStops` | `fs`, `env` | `process`, `fs` |
| `testkit.stop.runToStop` | `fs`, `env`, `clock` | `process`, `fs` |
| `testkit.testInputs.writeTestInputs` | `process` | `fs` |

A procedure that writes `process` starts a program of the host. Give it only to a caller that can do that.

`testkitEntryManifests` gives the manifest of each entry, by its name.

## The entries with no procedure

| Entry | The cause |
| --- | --- |
| `./arbitrary` | The one function `uniformDouble` gives an arbitrary of fast-check, an object with methods. |
| `./fakes` | The one function `createFakeEventTarget` gives an event target with methods. |
| `./flip` | runFlip needs the functions of the fault that it puts in and takes out. |
| `./folder-fixture` | folderFixture gives an object with functions, which makes and removes a copy of a folder. |
| `./git-fixture` | The one function `gitFixtures` gives an object with functions, which make and remove repositories for a test. |
| `./http-peer` | Each function gives a running peer with functions, which the test stops. |
| `./metamorphic` | Each function takes or gives a relation, and a relation holds the function that changes an input. |
| `./model` | Each function takes a step or a list of steps, and a step holds the function that it runs. |
| `./otel` | Each function gives or takes the capture of the telemetry of its own process, an object with methods. |
| `./otlp` | The one function `startOtlpCollector` gives a running collector with methods, which the test stops. |
| `./propagation` | The gate needs transports, and a transport holds the function that calls a handler. The entry also needs the optional package @opentelemetry/api. |
| `./property-limit` | The entry sets the time limit of the properties in the process of the test. It gives no data to a caller. |
| `./property-limit/setup` | The entry is a setup file of Vitest. It exports no function. |
| `./stop-point` | `stopPoint` stops its own process. The procedure testkit.stop.parseProgress covers `parseProgress`, the one other function. |
| `./test-cpu/setup` | The entry is a setup file of Vitest. It exports no function. |
| `./test-inputs/child` | The entry is a file that a child process of a test loads. It exports no function. |
| `./test-inputs/setup` | The entry is a setup file of Vitest. It exports no function. |
| `./test-plan/vitest` | The entry is a part of the configuration of Vitest, which holds classes and functions. |
| `./warm-pool` | Each function gives a pool or a resource with functions, which the tests of one process share. |
| `./xmpp` | `startXmppServer` gives a running server with methods, and the two checks examine its script. The entry also needs an optional package for XML. |

## The functions with no procedure

2 functions of the root entry have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `markdownExamples` | `output-not-json` | The result is a list of examples, and each example has the function `run`. |
| `rejects` | `function-parameter` | It needs the function `start`, which gives the promise to examine. |

The file `wraps.unwrapped.json` gives the reason for each such function of the other entries.

## Update the manifest

After an update of `@mark1russell7/rigor-testkit`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package testkit
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
