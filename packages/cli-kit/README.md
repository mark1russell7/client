# @procedures/cli-kit

[![npm](https://img.shields.io/npm/v/@procedures/cli-kit?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/cli-kit)

```sh
npm install @procedures/cli-kit @procedures/client
```

The home of command-line arguments. The flags come from the input schemas, and the help comes from the metadata of the procedures. `createProcedureCli()` makes a program for any procedure registry. `commandLineOf()` gives the command line of an input, and the parse of that command line gives the same input. An import of the package root registers nothing. The `mark` CLI uses the same parts.

## A program in five lines

```ts
import { createProcedureCli } from "@procedures/cli-kit";
import { registry } from "./procedures.js";

const cli = createProcedureCli({ name: "tool", version: "1.0.0", procedures: registry });
process.exitCode = await cli.run(process.argv.slice(2));
```

The program gives these functions for each procedure:

- `tool job status j1` starts the procedure `job.status`. The fields of `meta.args` take the arguments in order.
- Each field of the input schema is a flag: `--holder me`, or the kebab-case name of a camelCase field. A boolean field also takes `--no-<flag>`.
- `meta.shorts` gives the short flags: `{ all: "a" }` makes `-a`.
- `tool --help`, `tool job --help` and `tool job status --help` show the help of the program, of a group and of a command.
- `--json` writes the result as JSON. `--format table` writes a table.
- `--data '{"id":"j1"}'` gives the input as one JSON object. The flags and the arguments go over its fields.
- A value `@<file>` is the text of the file, for example `--body @notes.md` or `--data @input.json`. A value `@@<text>` is the text `@<text>`.
- In a terminal, the program asks for each necessary argument that is missing. It does not ask with `--no-input` or when the environment variable `CI` is set. It also does not ask when `meta.interactive` is `false`.
- The exit code is 1 for an unknown command, an invalid input and an error. A result with `success: false`, or with an `exitCode` that is not 0, also gives 1.

## The options

| Option | What it gives |
| --- | --- |
| `name` | The name of the program in the help and in the messages. |
| `procedures` | The commands: procedures, a `ProcedureRegistry`, or descriptions with `path`, `metadata` and `fields`. A function gives them at the start. |
| `client` | The client that runs the commands, for example a `Client` over HTTP. A function makes it from the global flags. Without it, the commands run in this process. |
| `globals` | More global flags, for example `{ long: "port", takesValue: true, description: "The port of the daemon" }`. |
| `format` | The format hooks, by the path of the procedure with dots. |
| `version`, `description`, `footer` | The text of `--version` and of the help of the program. |
| `print`, `terminal`, `ask`, `readFile` | The output, the terminal state, the questions and the file reader. Tests give fakes. `readFile: false` turns `@<file>` off. |

## A format hook for each procedure

A format hook writes the human output of one procedure. It gives a text or a list of lines, or it prints with `context.print` and gives nothing. `--json` and `--format table` do not use the hook.

```ts
const cli = createProcedureCli({
  name: "headroom",
  procedures,
  client: (globals) => connectTo(Number(globals.port ?? 4730)),
  globals: [{ long: "port", takesValue: true, description: "The port of the daemon" }],
  format: {
    "job.status": (job) => `${job.name}: ${job.state}`,
  },
});
```

## The parts

The parts of the program are also exports: `parseCommandLine`, `generateHelp`, `groupHelp`, `rootHelp`, `askMissing`, `formatOutput` and `failureOf`. `mark` uses them with its own modes: the warm server, the manifest and the REPL.

## The command line of an input

`commandLineOf(command, input)` is the inverse of the parse. Use it when a program starts another program with an input.

```ts
import { commandLineOf } from "@procedures/cli-kit";

commandLineOf(libNew, { name: "my-package", preset: "lib", dryRun: true });
// ["lib", "new", "--preset=lib", "--dry-run", "--", "my-package"]
```

The rules:

- Each flag holds its value in the same word: `--name=value`. Thus a value that starts with `-` stays a value.
- The positional fields (`args` of the metadata) come after `--`. A last array field gives one word for each item.
- A text that starts with `@` gets a second `@`, because the parse reads `@<file>` as the text of a file. Give `readsFiles: false` for a program that reads no file.
- A value that the parse cannot give back exactly is a `CommandLineError` with the code `NOT_EXACT`. An example is the number 5 in a field that also takes a text. A field that the command does not declare is an `UNKNOWN_FIELD` error.
- A command with no input schema gets each key as it is: a text as it is, and each other value as JSON.

A property test holds the law: the parse of `commandLineOf(command, input)` gives `input` for each field kind, each text and each option.

## The procedures

The entry `@procedures/cli-kit/module` gives three procedures as data. `import "@procedures/cli-kit/register"` registers them in the global registry. Each procedure is pure: it reads no file and starts no command. A command is a description with the JSON Schema of its input. Thus a program in any language can use these rules.

| Procedure | Input | Output |
| --- | --- | --- |
| `cli.parse` | `argv`, the `commands`, the program `name` and more `globals` | the command `path`, `found`, the `input`, the `globals`, the `extraArguments`, the `errors` and the `problems` |
| `cli.help` | the program `name`, the `commands`, a `path` and the program `version`, `description` and `footer` | the `kind` (`program`, `group` or `command`) and the `text` |
| `cli.argv` | a `command`, an `input`, `readsFiles`, `positional` and `extraArguments` | the `argv` |

Each problem of a parse is also a record: a `code`, the `flag`, the `field` and the `message`. `PARSE_PROBLEM_CODES` gives the codes. The `errors` list holds the messages of the same records, in the same order. A program of `createProcedureCli()` gets the records through its `onProblems` option.

```ts
import "@procedures/cli-kit/register";

const { argv } = await client.call(["cli", "argv"], { command: { path: ["lib", "new"] }, input: { name: "x" } });
// ["lib", "new", "--name=x"]
```
