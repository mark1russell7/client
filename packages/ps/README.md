# @procedures/ps

[![npm](https://img.shields.io/npm/v/@procedures/ps?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/ps)

The program `ps` of Linux and macOS as a typed procedure. It starts `ps` with argv, not through a shell, and it gives the processes as data.

## Install

```bash
pnpm add @procedures/ps @procedures/client
```

A host registers the procedure with `createRegistry(psModule)`, or with `import "@procedures/ps/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `ps.list` | `ps -ww -o … -A` or `-p <ids>` | reads `process`, idempotent |

Each row has `pid`, `ppid`, `pgid`, `uid`, `state`, `rssBytes`, `elapsedSeconds`, `name` and `commandLine`. The input `pids` selects processes. An id with no process gives no row. The input `commandLine: false` leaves out the command lines. A command line can hold a secret.

`ps` cannot put a name with spaces before another column. Thus a second run reads the command lines. A process that starts or ends between the runs has no command line.

Windows has no `ps`. On Windows, use `powershell.processes` of `@procedures/powershell`.

A root of the files refuses the procedure, because `ps` reads the processes of the whole host.

## Example

```ts
const { processes } = await client.exec(["ps", "list"], {});
const children = processes.filter((row) => row.ppid === process.pid);
```

## The program

The program comes from the host, not from the input. The procedure uses the `executable` option of `createPsModule()`, then the variable `PS_EXE`, then `/usr/bin/ps` or `/bin/ps`, then the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, with the name `ps list`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a name, a command line or another part of the output.

## Tests

The parser tests use real output of procps. The other tests use the fake shell of `@procedures/shell/testing`. One test starts the real `ps` for the process of the test. It reads only.
