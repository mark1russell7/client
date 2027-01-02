# @procedures/cli-kit

[![npm](https://img.shields.io/npm/v/@procedures/cli-kit?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/cli-kit)

```sh
npm install @procedures/cli-kit @procedures/client
```

The home of command-line arguments. The flags come from the input schemas, and the help comes from the metadata of the procedures. `createProcedureCli()` makes a program for any procedure registry. `commandLineOf()` gives the command line of an input, and the parse of that command line gives the same input. An import of the package root registers nothing.

## A program in five lines

```ts
import { createProcedureCli } from "@procedures/cli-kit";
import { registry } from "./procedures.js";

const cli = createProcedureCli({ name: "tool", version: "1.0.0", procedures: registry });
process.exitCode = await cli.run(process.argv.slice(2));
```

The program gives these functions for each procedure:

- `tool job status j1` starts the procedure `job.status`. The fields of `meta.args` take the arguments in order.
- Each field of the input schema is a flag: `--holder me`, or the kebab-case name of a camelCase field. A boolean field also takes `--no-<flag>`. A union of objects has the fields of all its members.
- A global flag can be before the command, between two words of a group, or after the command. A boolean global flag takes its value only in the same word: `--json=false`.
- The word `null` gives null in a field that takes null, but a text field keeps it as text.
- `meta.shorts` gives the short flags: `{ all: "a" }` makes `-a`. The value of a short flag can be in the same word: `-n5` or `-n=5`.
- `meta.aliases` gives more names to a flag: `{ allowFields: ["allow-field"] }` makes `--allow-field`. The name of a field always stays the flag of that field.
- `meta.separators` reads a list in one flag: `{ only: "," }` makes `--only=a,b`. A repeated flag adds up, and a JSON array holds an item with a comma. An argument is always one item.
- `tool --help`, `tool job --help` and `tool job status --help` show the help of the program, of a group and of a command.
- `--json` writes the whole result as JSON. The plain text of a result with a `message` or an `output` is only that text. `--format table` writes a table.
- `--json` of a stream writes one line for each item (NDJSON), so another program can read the items one by one.
- `--data '{"id":"j1"}'` gives the input as one JSON object. The flags and the arguments go over its fields. A key that the command does not have gives a warning.
- A value `@<file>` is the text of the file, for example `--body @notes.md` or `--data @input.json`. A value `@@<text>` is the text `@<text>`.
- In a terminal, the program asks for each necessary argument that is missing. After a wrong answer, it asks again, three times at most. Quotes hold a value with a space in the answer of a list. The program does not ask with `--no-input` or when the environment variable `CI` is set. It also does not ask when `meta.interactive` is `false`.
- The exit code is 1 for an unknown command, an invalid input and an error. A result with `success: false`, with an `exitCode` that is not 0, or with a `signal` that stopped the command, also gives 1. `usageExitCode` gives another code to an unknown command and to an invalid input.

## The options

| Option | What it gives |
| --- | --- |
| `name` | The name of the program in the help and in the messages. |
| `procedures` | The commands: procedures, a `ProcedureRegistry`, or descriptions with `path`, `metadata` and `fields`. A function gives them at the start. |
| `client` | The client that runs the commands, for example a `Client` over HTTP. A function makes it from the global flags for one run, and the program closes that client after the call. Without the option, the commands run in this process. |
| `globals` | More global flags, for example `{ long: "port", takesValue: true, description: "The port of the daemon" }`. A flag with the name of a standard flag changes its letter and its text, and not its meaning. |
| `defaultCommand` | The path of the command that starts when the command line names no command. |
| `onProblems` | The function that gets the problems of a wrong command line as records, before the program prints them. |
| `usageExitCode` | The exit code of a wrong command line, for example 2. The default is 1. |
| `format` | The format hooks, by the path of the procedure with dots. |
| `version`, `description`, `footer` | The text of `--version` and of the help of the program. |
| `print`, `terminal`, `ask`, `readFile` | The output, the terminal state, the questions and the file reader. Tests give fakes. `readFile: false` turns `@<file>` off. |

## A program with no command word

`defaultCommand` names the command that starts when the command line names none. In a program with only that command, no word names a command. Each word is then an argument, and `--help` shows the help of the command.

```ts
import { createProcedureCli } from "@procedures/cli-kit";
import { lint } from "./procedures.js";

const cli = createProcedureCli({
  name: "prose-lint",
  procedures: [lint],
  defaultCommand: ["prose", "lint"],
  usageExitCode: 2,
  footer: ["Exit codes:", "  0  No problem", "  1  A problem", "  2  A wrong command line"],
});
await cli.run(["--format", "github", "docs"]);
```

The flags of the default command win over the global flags. In a program with more commands, the first word after the global flags names a command. Another word there is an argument of the default command, and the parse gives a problem when that command takes no argument.

## A format hook for each procedure

A format hook writes the human output of one procedure. It gives a text or a list of lines, or it prints with `context.print` and gives nothing. `--json` and `--format table` do not use the hook. The type of the result is `unknown`, because the program does not check it. Give the hook the type that the procedure has.

```ts
import { createProcedureCli } from "@procedures/cli-kit";
import { connectTo, registry, type Job } from "./procedures.js";

const cli = createProcedureCli({
  name: "jobs",
  procedures: registry,
  client: (globals) => connectTo(Number(globals["port"] ?? 4730)),
  globals: [{ long: "port", takesValue: true, description: "The port of the daemon" }],
  format: {
    "job.status": (result) => {
      const job = result as Job;
      return `${job.name}: ${job.state}`;
    },
  },
});
process.exitCode = await cli.run(process.argv.slice(2));
```

## The parts

The parts of the program are also exports: `parseCommandLine`, `generateHelp`, `groupHelp`, `rootHelp`, `askMissing`, `formatOutput` and `failureOf`. A program with more modes, for example a REPL, can use them one by one.

A program that uses only `parseCommandLine()` has no schema that checks the input. `checkValues: true` gives a problem for a text that is not in the list of its enum. The options also have `defaultCommand`, and the result has `defaulted: true` when that command started.

`metadataProblems(command)` checks the CLI metadata of a command: a name of no field, one letter for two fields, or a name that another flag has. It gives the problems as data. A test can hold them at zero for each procedure:

```ts
import { metadataProblems } from "@procedures/cli-kit";
import { registry } from "./procedures.js";

const problems = registry.getAll().flatMap((procedure) => metadataProblems(procedure));
if (problems.length > 0) throw new Error(problems.map((problem) => problem.message).join("\n"));
```

## The command line of an input

`commandLineOf(command, input)` is the inverse of the parse. Use it when a program starts another program with an input.

```ts
import { commandLineOf } from "@procedures/cli-kit";
import { libNew } from "./procedures.js";

commandLineOf(libNew, { name: "my-package", preset: "lib", dryRun: true });
// ["lib", "new", "--preset=lib", "--dry-run", "--", "my-package"]
```

The rules:

- Each flag holds its value in the same word: `--name=value`. Thus a value that starts with `-` stays a value.
- The positional fields (`args` of the metadata) come after `--`. A last array field gives one word for each item.
- A text that starts with `@` gets a second `@`, because the parse reads `@<file>` as the text of a file. Give `readsFiles: false` for a program that reads no file.
- A value that the parse cannot give back exactly is a `CommandLineError` with the code `NOT_EXACT`. An example is the number 5 in a field that also takes a text. A field that the command does not declare is an `UNKNOWN_FIELD` error.
- `path: false` leaves out the path. Use it for a program whose default command is this command.
- A command with no input schema gets each key as it is: a text as it is, and each other value as JSON. The program that reads it converts each text by its own types. Thus the text `5` and the number 5 are the same word there, and the law below needs a schema.

A property test holds the law for a command with an input schema. The parse of `commandLineOf(command, input)` gives `input` for each field kind, each text and each option.

## The procedures

The entry `@procedures/cli-kit/module` gives three procedures as data. `import "@procedures/cli-kit/register"` registers them in the global registry. Each procedure is pure: it reads no file and starts no command. A command is a description with the JSON Schema of its input. Thus a program in any language can use these rules.

| Procedure | Input | Output |
| --- | --- | --- |
| `cli.parse` | `argv`, the `commands`, the program `name`, more `globals`, a `defaultCommand` and `checkValues` | the command `path`, `found`, `defaulted`, the `input`, the `globals`, the `extraArguments`, the `errors` and the `problems` |
| `cli.help` | the program `name`, the `commands`, a `path`, more `globals`, a `defaultCommand` and the program `version`, `description` and `footer` | the `kind` (`program`, `group` or `command`) and the `text` |
| `cli.argv` | a `command`, an `input`, `readsFiles`, `positional`, `extraArguments` and `path` | the `argv` |

Each problem of a parse is also a record: a `code`, the `flag`, the `field` and the `message`. `PARSE_PROBLEM_CODES` gives the codes. The `errors` list holds the messages of the same records, in the same order. A program of `createProcedureCli()` gets the records through its `onProblems` option. It adds the codes `UNKNOWN_COMMAND`, `BAD_FORMAT`, `BAD_DATA` and `INVALID_INPUT` after the parse.

```ts
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import type { CliArgvOutput } from "@procedures/cli-kit";
import { cliKitModule } from "@procedures/cli-kit/module";

const registry = createRegistry(cliKitModule);
const client = new Client({ transport: new LocalTransport({ registry }) }).useRegistry(registry);

const method = pathToMethod(["cli", "argv"]);
const { argv } = await client.call<unknown, CliArgvOutput>(method, { command: { path: ["lib", "new"] }, input: { name: "x" } });
console.log(argv);
// ["lib", "new", "--name=x"]
```
