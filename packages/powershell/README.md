# @procedures/powershell

[![npm](https://img.shields.io/npm/v/@procedures/powershell?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/powershell)

PowerShell as typed procedures. A procedure gives a script and its parameters to PowerShell, and gives the objects of its pipeline as JSON values. PowerShell starts with a fixed argument list, not through a shell. The script does not go on the command line.

## Install

```bash
pnpm add @procedures/powershell @procedures/client
```

A host registers the procedures with `createRegistry(powershellModule)`, or with `import "@procedures/powershell/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Script | Effects |
| --- | --- | --- |
| `powershell.invoke` | the script of the caller, with its parameters as `$params` | reads and writes `process` |
| `powershell.processes` | the processes of the CIM class `Win32_Process`, or one process by `pid` | reads `process`, idempotent |
| `powershell.version` | the fields of `$PSVersionTable` | reads `process`, idempotent |

`powershell.invoke` gives `{ values, messages }`. Each object of the pipeline of the script is one JSON value. Each message has its stream: `warning`, `verbose`, `debug`, `information` (also `Write-Host`) or `error`. Text that the script writes to the console directly becomes a `console` message. The standard error becomes a `stderr` message.

The input `depth` (default 4, at most 98) sets the levels of objects in each value. PowerShell writes a deeper object as its text. A script and the JSON of its parameters can each have at most 32000 characters.

`powershell.processes` gives `{ processes }`. Each row has the `pid`, the `ppid`, the `name`, the `path`, the `commandLine`, the `startTime` in milliseconds since 1970 and the `workingSet` in bytes. Windows hides the path and the command line of a process of another user. Only Windows has the class `Win32_Process`. On another system, the procedure throws a script error.

`powershell.version` gives `{ found, version, edition, os, platform }`. A host with no PowerShell of the edition gives `found: false`. This is an answer, not an error.

A failed script throws `PowershellScriptError` with the code `POWERSHELL_SCRIPT`. Its `record` has the `phase`, the message, the .NET type, the error id, the category, and the line and column in the script. The phase is `parse` for a syntax error, `run` for an error of the script, and `exit` when PowerShell ended before the result. The error also keeps the messages before the failure.

A root of the files refuses each procedure. A script reads and changes the whole host, and a root of the files cannot confine it.

## Example

```ts
const { values } = await client.exec(["powershell", "invoke"], {
  script: "Get-Service -Name $params.name | Select-Object Name, Status",
  params: { name: "Spooler" },
});

const { found, version } = await client.exec(["powershell", "version"], { edition: "core" });
```

The script reads its parameters as `$params`, so a value of the caller does not become code. Do not put a value of a caller into the text of a script.

## The program

The program comes from the host, not from the input. The edition `desktop` is Windows PowerShell 5.1 (`powershell.exe`), and the edition `core` is PowerShell 7 (`pwsh`). The default edition is `desktop` on Windows and `core` on other systems. The input `edition` or the `edition` option of `createPowershellModule()` selects the other one.

The program of an edition is the `executables` option of `createPowershellModule()`, then the variable `POWERSHELL_EXE` or `PWSH_EXE`. Next come the install paths, then the `PATH`. Windows PowerShell is in the `System32` folder of Windows. PowerShell 7 is in the `Program Files` folder on Windows, in the folders of Homebrew on macOS, and in `/usr/bin`, `/opt/microsoft/powershell/7` or `/snap/bin` on Linux. Thus a program of the same name in the working folder cannot replace an installed PowerShell.

Each run has the arguments `-NoProfile -NonInteractive -EncodedCommand <wrapper>`. The wrapper is a fixed script of this package. The script, its parameters and the depth go to the wrapper in three environment variables. The wrapper removes these variables before the script runs, so a program that the script starts does not get them.

## Notes on scripts

- End a script with `return`, not with `exit`. After `exit`, PowerShell ends before the wrapper writes the result. The procedure then throws a script error with the phase `exit`.
- The wrapper stops at the first error (`$ErrorActionPreference = 'Stop'`). To go on after an error, set `$ErrorActionPreference = 'Continue'` in the script.
- In Windows PowerShell 5.1, a text that a native program writes to the standard error is an error under `Stop`. Set `$ErrorActionPreference = 'Continue'` before such a program.
- The two editions write a date in different forms. Windows PowerShell 5.1 gives `/Date(<milliseconds>)/`, and PowerShell 7 gives ISO 8601 text. Give a date as a number or as text from the script, for example `(Get-Date).ToString('o')`.
- `-NonInteractive` refuses each prompt, for example `Read-Host` or `Write-Debug -Debug` in Windows PowerShell 5.1.

## Observability

Each run has a span of kind CLIENT in the trace of the procedure call, for example `powershell invoke` or `pwsh version`. The span has the `process.*` attributes of the OpenTelemetry semantic conventions. Each run also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has the script, a parameter or the output.

## Tests

The tests of the procedures, the parsers and the telemetry use the fake shell of `@procedures/shell/testing`. The fixtures are real output of the wrapper on Windows PowerShell 5.1. The file `real.test.ts` starts the real PowerShell of the host, for each edition that the host has. Each script of that file only reads: it computes values, writes messages, throws an error, or reads the process list. No test changes the host.
