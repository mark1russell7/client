# @procedures/service

[![npm](https://img.shields.io/npm/v/@procedures/service?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/service)

The functions of [`@mark1russell7/service`](https://www.npmjs.com/package/@mark1russell7/service) as procedures: backoff, limits, timers and checks of a service as data. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/service @procedures/client
```

A host registers the procedures with `createRegistry(serviceModule)`, or with `import "@procedures/service/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 164 procedures in the namespace `service`: 56 of the root entry of the library, and the others of its 23 other entries.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Most procedures have no effects. These procedures have one:

| Procedure | Effect |
| --- | --- |
| `backoffDelay` | It draws a random number when the call gives no `random`. |
| `logEvents` | It writes a record to the console. |

`service.quotaStep` decides one step of a quota as data. The caller keeps the record of the quota and gives it to the next call.

`serviceManifest` gives the names, the schemas and the effects of each procedure.

## The procedures of the other entries

A procedure of an entry has the name of the entry in its path, for example `service.host.discoveryOf`. When two entries export one function, one of them has the procedure.

| Entry | Namespace | Procedures |
| --- | --- | --- |
| `./admission` | `service.admission` | `wholeCost` |
| `./authority` | `service.authority` | `arbiterOf`, `defaultArbiter`, `domainOf`, `leaseProblems`, `needsAgreement`, `overflowOf`, `processesOf`, `splitterOf`, `totalOf`, `walkLeases`, `writerInstance` |
| `./browser` | `service.browser` | `browserHttpMeetings`, `browserHttpProblems`, `browserWsMeetings`, `browserWsProblems` |
| `./canary` | `service.canary` | `canaryProblems` |
| `./diagnosis` | `service.diagnosis` | `portProblems`, `verdictProblem` |
| `./graph-live` | `service.graphLive` | `graphChange`, `graphLayers`, `graphProblems` |
| `./graph-runner` | `service.graphRunner` | `capsOf`, `configOf`, `readinessOf`, `shownConfig`, `touchedNodes` |
| `./grpc` | `service.grpc` | `codeName`, `grpcMeetings`, `grpcOperations`, `grpcOptions`, `grpcTarget`, `specProblems` |
| `./handover` | `service.handover` | `isHandoverMessage` |
| `./host` | `service.host` | `discoveryOf`, `groupProblems`, `inspectInstanceLock`, `installService`, `joinPath`, `lockText`, `nextReadyWindow`, `parseDiscovery`, `parseEnvFile`, `parseLockOwner`, `probeOnce`, `probeProblems`, `readDiscovery`, `readyTimesPath`, `removeDiscovery`, `renderSystemdTimer`, `renderSystemdUnit`, `renderTaskXml`, `sameProcess`, `servicePaths`, `serviceProblems`, `serviceStatus`, `startOrder`, `startService`, `stopService`, `stopTree`, `supervisorNote`, `systemdArg`, `uninstallService`, `utf16le`, `watchProblems`, `windowsArg`, `writeDiscovery` |
| `./http` | `service.http` | `endRecord`, `limitedResponse`, `outcomeResponse`, `pathOf` |
| `./http-client` | `service.httpClient` | `agentOptions`, `httpClientMeetings`, `optionsRequest`, `sessionCheckDetection`, `sessionCheckProblems`, `specProblems` |
| `./http-folder` | `service.httpFolder` | `contentTypeOf` |
| `./liveness` | `service.liveness` | `durationWords`, `endFileOf`, `heartbeatLine`, `livenessDetectionMs`, `livenessUrl`, `readLastEnd`, `startLine`, `writeLastEnd` |
| `./loop` | `service.loop` | `scheduleProblems` |
| `./mongodb` | `service.mongodb` | `mongoMeetings`, `specProblems` |
| `./pg` | `service.pg` | `pgMeetings`, `specProblems` |
| `./rabbitmq` | `service.rabbitmq` | `rabbitMeetings`, `specProblems` |
| `./redis` | `service.redis` | `commandName`, `meetings`, `specProblems` |
| `./rollout` | `service.rollout` | `rolloutProblems`, `rolloutState` |
| `./schedule` | `service.schedule` | `cronProblems` |
| `./scope` | `service.scope` | `readTimeout` |
| `./websocket` | `service.websocket` | `firstDetector`, `retryBackoff`, `retryProblems`, `specProblems`, `unwatched`, `upgradeRequest`, `wsMeetings`, `wsUrl` |

These procedures use the host. Each other procedure of an entry has no effect:

| Procedure | Reads | Writes |
| --- | --- | --- |
| `service.host.discoveryOf` | `process` | none |
| `service.host.inspectInstanceLock` | `fs`, `process` | none |
| `service.host.installService` | `fs`, `process`, `env` | `fs`, `process` |
| `service.host.probeOnce` | `network`, `fs`, `process` | none |
| `service.host.readDiscovery` | `fs`, `process` | `fs` |
| `service.host.removeDiscovery` | `fs`, `process` | `fs` |
| `service.host.sameProcess` | `process` | none |
| `service.host.servicePaths` | `process`, `env` | none |
| `service.host.serviceStatus` | `fs`, `process`, `env` | none |
| `service.host.startService` | `fs`, `process`, `env` | `process` |
| `service.host.stopService` | `fs`, `process`, `env` | `process`, `fs` |
| `service.host.stopTree` | `process` | `process` |
| `service.host.uninstallService` | `fs`, `process`, `env` | `fs`, `process` |
| `service.host.writeDiscovery` | `process` | `fs` |
| `service.liveness.readLastEnd` | `fs` | none |
| `service.liveness.writeLastEnd` | none | `fs` |

A procedure that writes `process` starts or stops programs of the host. Give it only to a caller that can do that. The parameter `ports` is an empty object: the procedure then uses the ports of Node.js.

`serviceEntryManifests` gives the manifest of each entry, by its name.

## The entries with no procedure

| Entry | The cause |
| --- | --- |
| `./backoff` | The root entry has its 4 functions, and the procedures `service.*` cover them. |
| `./channel` | Each function gives or takes a channel. A channel joins the tasks of one process, and a wait on it has no end for another caller. |
| `./clock` | The root entry has its 2 functions, and each one gives a clock with methods. |
| `./elected` | Each function gives a voter, a holder or a disk with methods, for the life of its process. |
| `./fallback` | The one function `fallback` needs the function `next`, which gives the next path to try. |
| `./graph` | The root entry has its 4 functions, and the procedures `service.*` cover them. |
| `./heartbeat` | The root entry has its 2 functions. The procedure service.detectionTime covers the one with a JSON input. |
| `./limiter` | The root entry has its 21 functions, and the procedures `service.*` cover the ones with a JSON form. |
| `./node-types` | Each function gives a node type, an object with functions that `runGraph` calls. |
| `./otel` | The recorders are functions, and the readers of the trace give the state of the process of their caller. The entry also needs the optional package @mark1russell7/otel-ts. |
| `./removal` | The one function `removalGuard` gives a guard with the method `report`. |
| `./rules` | The entry exports the rules as constants. It exports no function. |
| `./slices` | The one function `runSlices` needs a work as an iterator, which runs code of its caller at each step. |
| `./testing` | The functions give fakes and hosts with methods, which a test uses in its own process. `seeded` gives a function of random numbers, and `@procedures/generators` has the draws as data. |
| `./thread` | The functions serve a worker thread: they give and take instances of `Error`, and they send messages of the thread of their caller. |
| `./throttle` | The one function `throttle` needs the function `run`, which it calls at most one time in each interval. |

## The functions with no procedure

17 functions of the root entry have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `consoleLogger` | `function-parameter` | It needs the methods of a console, which its option gives. |
| `embeddedProcess` | `output-not-json` | The result is a process with a promise and methods. |
| `heartbeat` | `function-parameter` | It needs the function `ping`. |
| `keyedLimiter` | `overload` | It has two signatures, and the result is a limiter with methods. |
| `keyedQuota` | `input-not-json` | It needs a store with the method `change`. |
| `memoryQuotaStore` | `output-not-json` | The result is a store with methods. |
| `memoryStore` | `output-not-json` | The result is a store with methods. |
| `platformClock` | `output-not-json` | The result is a clock with the method `now`. |
| `processPortOf` | `function-parameter` | It needs the function `find`, which gives the process of the host. |
| `queueDrain` | `function-parameter` | It needs a source function that gives the next job. |
| `retrier` | `input-not-json` | It needs a clock with the method `now`. |
| `retry` | `function-parameter` | It needs the function `run`, which it starts again. |
| `service` | `output-not-json` | The result is a service builder with methods. |
| `takeQuotas` | `overload` | It has two signatures, and it needs quotas with the method `take`. |
| `unrefClock` | `overload` | It has two signatures, and the result is a clock with the method `now`. |
| `watchdog` | `function-parameter` | It needs a trace function. |
| `workerLoop` | `function-parameter` | It needs the functions of a worker. |

The file `wraps.unwrapped.json` gives the reason for each such function of the other entries.

## Update the manifest

After an update of `@mark1russell7/service`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package service
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
