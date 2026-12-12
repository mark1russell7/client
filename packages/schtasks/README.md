# @procedures/schtasks

[![npm](https://img.shields.io/npm/v/@procedures/schtasks?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/schtasks)

The Windows Task Scheduler CLI (`schtasks`) as typed procedures. Each procedure starts schtasks with argv, not through a shell. A query gives the tasks as data.

## Install

```bash
pnpm add @procedures/schtasks @procedures/client
```

A host registers the procedures with `createRegistry(schtasksModule)`, or with `import "@procedures/schtasks/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Command | Effects |
| --- | --- | --- |
| `schtasks.create` | `/Create /TN <name> /XML <file> [/F]` | reads `fs` and `schtasks`, writes `schtasks` and `process`, idempotent |
| `schtasks.run` | `/Run /TN <name>` | reads `schtasks`, writes `schtasks` and `process` |
| `schtasks.end` | `/End /TN <name>` | reads `schtasks`, writes `schtasks` and `process`, idempotent |
| `schtasks.delete` | `/Delete /TN <name> /F` | writes `schtasks`, destructive |
| `schtasks.change` | `/Change /TN <name> /ENABLE` or `/DISABLE` | writes `schtasks`, idempotent |
| `schtasks.query` | `/Query [/TN <name>] /FO CSV [/V]` | reads `schtasks`, idempotent |

A task name has its folders, for example `\Tools\Backup`. The procedures refuse a name with one of `/ : * ? " < > |`, and a name that starts with `-`. Thus schtasks cannot read a name as a switch. The task file must be an absolute Windows path.

The procedures `create`, `run`, `end`, `delete` and `change` give `{ name, message }`. A failure throws `CliToolError` with the exit code and the error text of schtasks.

`schtasks.query` gives `{ found, tasks }`. Each row has the name, the folder and the status. It also has the next and last run, the last result as a number, `enabled`, the program and the user. Each row also keeps the raw fields by the header text. For a name that schtasks does not find, the query gives `found: false`. This is an answer, not an error.

A root of the files refuses each procedure. A task starts a program as a user of the host, and Task Scheduler is outside each root.

## Example

```ts
import { encodeTaskXml } from "@procedures/schtasks";
import { writeFileSync } from "node:fs";

writeFileSync("C:\\tasks\\backup.xml", encodeTaskXml(xml));
await client.exec(["schtasks", "create"], { name: "\\Tools\\Backup", xmlFile: "C:\\tasks\\backup.xml" });

const { found, tasks } = await client.exec(["schtasks", "query"], { name: "\\Tools\\Backup" });
if (found) console.log(tasks[0].status, tasks[0].lastResult);
```

`encodeTaskXml()` gives the bytes of a task file: UTF-16 LE with one byte order mark. Task Scheduler reads a task file in this encoding.

## The program

The program comes from the host, not from the input. The procedures use the `executable` option of `createSchtasksModule()`, then `schtasks.exe` in the `System32` folder of Windows, then `schtasks` on the `PATH`. With the full path, a `schtasks.exe` in the working folder cannot replace it.

## Observability

Each command has a span of kind CLIENT in the trace of the procedure call, for example `schtasks query`. The span has the `process.*` attributes of the OpenTelemetry semantic conventions. Each command also gives a point of the histogram `procedure.cli.duration`. Each failure gives a log record in the trace. No span, point or record has a task name, a path or the output of schtasks.

## Tests

The tests use the fake shell of `@procedures/shell/testing`. No test starts the real schtasks. A test that starts `create`, `change`, `delete`, `run` or `end` changes the services of the host, so the package has no such test. The package has no live test. A live test can only start `query`, which reads and changes nothing. Such a test must stay optional. It starts only when a variable of the environment is set, and CI does not set this variable.

## Language

schtasks writes the header and the values in the language of the host. The parser reads the columns by position, so the fields are the same in each language. The typed `status` and `enabled` come from the English words. In another language, `status` is `other`, and `statusText` has the text of schtasks.
