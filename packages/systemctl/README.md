# @procedures/systemctl

[![npm](https://img.shields.io/npm/v/@procedures/systemctl?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/systemctl)

The program `systemctl` of systemd as typed procedures. Each procedure starts `systemctl` with argv, not through a shell. The questions give their answers as data.

## Install

```bash
pnpm add @procedures/systemctl @procedures/client
```

A host registers the procedures with `createRegistry(systemctlModule)`, or with `import "@procedures/systemctl/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `systemctl.show` | `show [--property=…] -- <unit>` | reads `process`, idempotent |
| `systemctl.isActive` | `is-active -- <unit>` | reads `process`, idempotent |
| `systemctl.isEnabled` | `is-enabled -- <unit>` | reads `process`, idempotent |
| `systemctl.start` | `start -- <units>` | reads and writes `process`, idempotent |
| `systemctl.stop` | `stop -- <units>` | reads and writes `process`, idempotent |
| `systemctl.restart` | `restart -- <units>` | reads and writes `process` |
| `systemctl.enable` | `enable [--now] -- <units>` | reads and writes `fs` and `process`, idempotent |
| `systemctl.disable` | `disable [--now] -- <units>` | reads and writes `fs` and `process`, idempotent |
| `systemctl.daemonReload` | `daemon-reload` | reads `fs`, writes `process`, idempotent |
| `systemctl.setProperty` | `set-property [--runtime] -- <unit> <name>=<value>` | reads `process`, writes `fs` and `process`, idempotent |

The input `user: true` selects the units of the user (`--user`). Each run has `--no-pager` and `--no-ask-password`. So no run waits for a password.

A unit name cannot start with `-`, and it cannot have a glob or a space. So one call changes only the units that it names. The units `-.slice` and `-.mount` start with `-`, so the procedures refuse them.

`systemctl.show` gives `{ found, properties }`. The answer has `found: false` for the state `not-found` of `LoadState`. `systemctl.isActive` gives `{ active, state }`, and `systemctl.isEnabled` gives `{ enabled, state }`. An inactive unit or a disabled unit is an answer, not an error. A run with no state word throws `CliToolError`, for example with no connection to the bus.

A root of the files refuses each procedure.

## Example

```ts
await client.exec(["systemctl", "daemonReload"], { user: true });
await client.exec(["systemctl", "enable"], { units: ["fleet.service"], user: true, now: true });
const { state } = await client.exec(["systemctl", "isActive"], { unit: "fleet.service", user: true });
```

## The program

The program comes from the host, not from the input. The procedures use the `executable` option of `createSystemctlModule()`, then the variable `SYSTEMCTL_EXE`, then `/usr/bin/systemctl` or `/bin/systemctl`, then the `PATH`.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `systemctl restart`. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a unit name, a value or the output.

## Tests

The parser tests use real output of systemd 257. The other tests use the fake shell of `@procedures/shell/testing`. No test starts the real `systemctl`, because a change of a unit changes the host.
