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

The package has 52 procedures in the namespace `service`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Most procedures have no effects. These procedures have one:

| Procedure | Effect |
| --- | --- |
| `backoffDelay` | It draws a random number when the call gives no `random`. |
| `logEvents` | It writes a record to the console. |

`service.quotaStep` decides one step of a quota as data. The caller keeps the record of the quota and gives it to the next call.

The package wraps the root entry of the library only.

`serviceManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

17 functions of the library have no procedure. The manifest gives each one with its reason:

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

## Update the manifest

After an update of `@mark1russell7/service`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package service
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
