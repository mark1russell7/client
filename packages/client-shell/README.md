# @procedures/shell

[![npm](https://img.shields.io/npm/v/@procedures/shell?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/shell)

```sh
npm install @procedures/shell
```

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-green.svg)](https://nodejs.org/)

> Generic shell command execution procedures - the foundation layer for all CLI wrapper packages in the Mark ecosystem.

## Table of Contents

- [Overview](#overview)
- [Installation](#installation)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [API Reference](#api-reference)
  - [shell.run](#shellrun)
  - [shell.exec](#shellexec)
  - [shell.which](#shellwhich)
  - [shell.stream](#shellstream)
  - [shell.parse](#shellparse)
  - [shell.estimate](#shellestimate)
  - [shell.words](#shellwords)
  - [shell.lock.read](#shelllockread)
- [Lock files](#lock-files)
- [Use Cases](#use-cases)
- [Cross-Platform Notes](#cross-platform-notes)
- [Integration](#integration)
- [Requirements](#requirements)
- [License](#license)

---

## Overview

**client-shell** provides low-level shell command execution as RPC procedures:

- **shell.run** - Spawn processes with arguments (no shell interpretation, safer)
- **shell.exec** - Execute command strings via shell (supports pipes, redirects)
- **shell.which** - Find command paths cross-platform
- **shell.stream** - Run a command with arguments, and give each output line while it runs. `stdin` is the text that the program reads
- **shell.parse** - Read a command line into argument lists, with no shell
- **shell.estimate** - Estimate the process starts of a command text
- **shell.words** - Read the words of each call of a program in a command text
- **shell.lock.read** - Read the owner and the state of a lock file

This package is the **foundation** for all CLI wrapper packages.

### Command helpers

The wrapper packages start their programs with the helpers of `@procedures/shell/command`. This entry point registers no procedures.

| Helper | What it does |
|---|---|
| `runCommand(command, options)` | It runs a program to its end and gives `exitCode`, `stdout`, `stderr` and `duration`. It does not throw. |
| `streamCommand(command, options)` | It gives each output line while the program runs, then an `exit` item. Its `input` is text, bytes or a stream for stdin. |
| `createLineSplitter(options)` | It splits chunks of output into lines, as `streamCommand` does, for a caller with its own pipes. It has no I/O. |
| `processes` | It records a long-running program: `start`, `list`, `waitFor`, `output`, `subscribe`, `follow`, `stop`. |
| `endCommand(child, options)` | It ends a command: SIGTERM, then SIGKILL after a grace, then the close of the output pipes. |
| `answerCode(result)`, `stopWords(result)`, `endWords(result)` | They read how a command ended. Refer to "The end of a command". |
| `didNotStart(result)` | It tells if a program did not start. `errorCode` has the reason. |
| `whichProgram(command, options)`, `pathFolders(env, platform)` | They give the file that a start of the command uses, and the folders of `PATH`. No program starts. |
| `killTree(child)` | It sends one signal to a child process and to all the processes that it started. |
| `spawnProgram(command, args, options)` | It starts a program that the caller keeps, for example a detached process with files as its standard input and output. It takes the options of `spawn` of Node, without `shell`, and it gives the child. |
| `spawnProgramSync(command, args, options)` | It starts a program and waits for its end, as `spawnSync` of Node does. |
| `execProgramSync(command, args, options)` | It starts a program, waits for its end and gives its standard output, as `execFileSync` of Node does. It throws when the program fails, with the fields `status`, `signal`, `stdout` and `stderr`. |
| `execProgram(command, args, options)` | It starts a program and gives a promise of its standard output and standard error, as the promise form of `execFile` of Node does. The promise fails when the program fails, when an abort or its `timeout` stops it, or when it writes more than `maxBuffer`. |
| `withinLimit(run, command, maxBuffer)` | It gives the result of `spawnProgramSync` back. It throws an `OutputLimitError` when the output passed its limit. |
| `readWithin(command, maxBuffer, read)` | It does the same for a call of `execProgramSync` or `execProgram`, which throws its fault. |

Past `maxBuffer`, Node cuts the output and gives an empty standard error. A caller that looks only at the status has no cause to tell. The text of `OutputLimitError` names the program and the limit.

The rules of the helpers:

- A helper passes the arguments as a list. No shell reads them.
- The `timeout` and the `signal` end the whole process tree. "The end of a command" gives the steps.
- A `timeout` of 0 or `Infinity` is no limit. A negative number and `NaN` start nothing, and the result has an `error`.
- Each output stream has a limit (`maxOutputBytes`, 64 MiB by default). The helper keeps the first bytes, or the last bytes with `keep: "tail"`.
- `maxStdoutBytes` gives stdout its own limit. So a large output goes to a file through `stdoutTo`, and stderr keeps a small limit.
- With `onLimit: "stop"`, the helper stops the process tree at once when an output stream passes its limit. The result has `stoppedAtLimit`.
- With `stdoutTo`, `runCommand` writes the bytes of stdout to a writable stream, not to the result. While the stream is full, the program waits.
- The helper ends the stream of `stdoutTo`. At an error of the stream, it stops the process tree, and the result has `outputError`.
- A program without an `input` gets an empty stdin.
- An `input` stream that fails stops the process tree, and the result has `inputError`. A program that closes its stdin early is no error.
- A start in a folder that does not exist fails with ENOENT, as a start of a program that is not there. **Deprecated:** a later version gives the code `ERR_NO_WORKING_FOLDER` for the folder.
- `runCommand` and `streamCommand` pipe an `input` stream to stdin. The end of the stream ends stdin. The helper does not destroy the stream.
- A line ends at `\n` or `\r\n`. A line longer than `maxLineLength` comes out in parts.
- When the reader of `streamCommand` is slow, the helper stops reading the pipes, so the program waits. `highWaterLength` is the limit of the lines that wait, in characters. Its default is four times `maxLineLength`.
- When the host exits, the helpers kill each child that still runs.
- At SIGINT, SIGTERM or SIGHUP, each child first gets that signal and 5 seconds. Then it gets SIGKILL, and the host ends. The result of such a command has the `signal` and `success: false`. A second signal ends the wait. A host with its own handler of the signal decides itself. A handler of `signal-exit`, or of a second copy of this package, is no such handler.
- `spawnProgram` and `spawnProgramSync` do not record the child, so the caller decides when it stops.
- On Windows, a program name with no folder starts only from a folder of `PATH`, not from the working folder. So a `git.exe` in a cloned repository does not start when a tool runs `git` in its folder. When no folder of `PATH` has the program, the start fails with ENOENT.
- Only this package starts programs in the repository of the procedures. The import rule `program-start-outside-shell` fails each other package that imports `node:child_process`. An import of the types is permitted.

```typescript
import { runCommand } from "@procedures/shell/command";

const result = await runCommand("git", { args: ["status", "--porcelain"], cwd, signal: ctx.signal });
```

#### The process starts of a command text

`estimateStarts(text)` of `@procedures/shell/estimate` estimates the process starts of a bash command from its text. It starts no program, so a guard can call it before the command starts, also in a browser. A builtin alone starts no process, and each other program counts two: the fork and the program. The estimate counts the body of a loop one time.

```typescript
import { estimateStarts } from "@procedures/shell/estimate";

estimateStarts("git log | head -3"); // { starts: 4, programs: 2, forks: 0, exact: true }
```

The same entry has the parts of a guard that reads the calls of one program. `readCommandText(text)` gives two texts. `raw` hides the bodies of the here-documents. `masked` also hides quotes and comments. The two texts have the length of the command, so an index of one is an index of the other. The substitutions that bash runs stay, also in double quotes and in the body of a here-document. `commandWords(raw, masked, start)` gives the words of the call from the end of its program name. A redirection is a word of its own, also with no space before it.

```typescript
import { commandWords, readCommandText } from "@procedures/shell/estimate";

const { raw, masked } = readCommandText("echo 'git' && git commit -m 'a | b'");
const call = /\bgit\b/.exec(masked)!;
commandWords(raw, masked, call.index + call[0].length); // ["commit", "-m", "a | b"]
```

`programCalls(text, program)` does these steps for each call of one program. A substitution among the words is text of its word.

```typescript
import { programCalls } from "@procedures/shell/estimate";

programCalls("git push $(echo origin) --force; git log", "git"); // [["push", "$(echo origin)", "--force"], ["log"]]
```

A name that bash makes at run time, for example `$TOOL a`, reads as a call of each program that it can be. An expansion with no quotes can make many words, so `$DIR/run.sh` reads as a call of each program. Write `"$DIR"/run.sh` for one program.

A program that a wrapper starts is a call: `env git`, `sudo -u me git`, `timeout 5 git`, `xargs git`, `eval "git a"` and `sh -c 'git a'`. Some forms stay hidden, so a guard does not rely on this function alone. Examples are a script that starts `git`, `find . -exec git`, `ssh host git` and a text that a pipe gives to `sh`. The doc comment of `programCalls` has the full list.

The readers know quotes, comments, arithmetic, substitutions, here-strings and here-documents. For another form, for example a quote with no end, they hide no text after it. Thus a guard sees too many calls, not too few. The field `exact` of `readCommandText`, `readProgramCalls` and `estimateStarts` is then `false`. After more than 8 nested wrappers, `exact` is also `false`, and a call can be absent. So a guard does not allow a command only because a result that is not exact has no call. `readProgramCalls(text, program)` gives `{ calls, exact }`.

#### The end of a command

`runCommand`, `streamCommand` and `execProgram` have one shared end. A time limit, an abort and an output limit use it, so each call settles:

1. The process group of the program gets SIGTERM.
2. After `killGraceMs` (5 seconds by default), each process of the group that is alive gets SIGKILL.
3. When the program ended, its output pipes get 250 ms. Then the helper closes them. Thus a child in another group that keeps the pipes does not hold the call.
4. When the program is alive 5 seconds after SIGKILL, the call ends with the error code `ERR_NO_END`. An example is a program of another user.

Windows has no process groups and no SIGTERM. There, `taskkill /T /F` ends the process tree at once, and a program cannot ignore it. After the end of the program, the helper does not know its children, so only step 3 applies to them.

`execProgram` starts its program in a process group of its own. With `detached: false`, the program stays in the group of the host, for example to read from the terminal. A stop then reaches only the program, not its children. `execProgramSync` and `spawnProgramSync` block the host, so they have the `timeout` of Node: one signal to the program, and no grace.

The result tells how the command ended (`CommandOutcome`). A program that ended by itself, with all its output, has none of these fields:

| Field | What it tells |
|---|---|
| `timedOut`, `timeLimitMs` | The time limit stopped the command. |
| `aborted` | An abort stopped the command, or it came before the start. |
| `signal` | The signal that ended the program. `SIGKILL` after a time limit tells that the program ignored SIGTERM. |
| `truncated` | An output stream was longer than its limit: `{ stdout, stderr }`. |
| `stoppedAtLimit` | An output stream passed its limit, and the helper stopped the command. |
| `outputError` | An error of the stream of `stdoutTo` stopped the command. |
| `inputError` | An error of the `input` stream stopped the command. |
| `error`, `errorCode` | The error that kept the program from starting or from ending. |

`success` is true only for a program that ended by itself with the exit code 0. A server that ends cleanly after SIGTERM exits with 0, but its result has `timedOut` and `success: false`.

A stopped program and a program that did not start have the exit code 1 when they give no code. Thus do not read `exitCode` alone as an answer. `answerCode(result)` gives the exit code only for a program that ended by itself:

```typescript
import { answerCode, endWords, runCommand } from "@procedures/shell/command";

const result = await runCommand("grep", { args: ["-q", word, file], timeout: 10_000 });
const code = answerCode(result);
if (code !== 0 && code !== 1) throw new Error(`grep failed (${endWords(result)})`); // "the time limit of 10000 ms stopped it"
const found = code === 0;
```

#### The processes that a job left

A test runner starts its browser in its own process group. When the job stops with an error, the browser goes on with no owner. `@procedures/shell/leftovers` ends such processes on Linux.

1. Give the job a mark: `runMark(variable, name, startedAt)` gives a variable and a value for the environment of the job.
2. At the end of the job, call `sweepRun(mark)`. It ends each process with the mark, and each descendant of such a process.

```typescript
import { spawnProgram } from "@procedures/shell/command";
import { runMark, sweepRun, sweepText } from "@procedures/shell/leftovers";

const mark = runMark("JOB_RUN", "browser-tests", Date.now());
const job = spawnProgram(process.execPath, ["tests.js"], { env: { ...process.env, [mark.variable]: mark.value } });
job.once("close", async () => {
  const text = sweepText(await sweepRun(mark));
  if (text !== null) process.stderr.write(`${text}\n`);
});
```

- Each process first gets SIGTERM. After `graceMs` (3 seconds), the processes that are still alive get SIGKILL. The sweep ends after `limitMs` (10 seconds), or one step of 200 ms later when the computer is slow.
- A process with no mark, or with the mark of another job, gets no signal. A mark with an empty value gives a `RangeError`.
- `hasOwner(cgroup, live, own)` keeps a process that another owner ends, for example a job queue. `own` is the cgroup of the sweep. An owner of the sweep itself does not count, because only the sweep ends the processes of its job.
- The span `processes sweep` has the counts `shell.sweep.left`, `shell.sweep.killed` and `shell.sweep.alive`. Its status is an error when a process did not end.
- A system with no `/proc` gives no process.

#### The span of a command

With an SDK of OpenTelemetry, each helper that starts a program makes one span for it.

- The name of the span is the program and its subcommand, for example `git status`. Its parent is the active span, for example the span of a procedure call.
- The subcommand comes from a closed list of each known program. For another word or another program, the name is the program alone.
- The span has `process.executable.name`, `procedure.cli.operation` (the subcommand), `process.pid` and `process.exit.code`.
- A failure adds `error.type` and the status `ERROR`. The message of the status is the first line of the error output, with the known secrets removed.
- The known secrets are the values with the name or the form of a secret in the arguments, the environment and a text of the standard input. The option `secrets` adds more.
- The value of `error.type` is the exit code, the code of a start error, `timeout`, `aborted`, `output_limit`, `output_error`, `input_error` or the signal.
- A stop is an error of the span also when the program then exited with 0.
- `shell.command.signal` is the signal that ended the program.
- With the option `answerExitCodes`, the caller names the exit codes that are an answer, for example 1 of `git diff --quiet`. Then the span has no error. `shell.run`, `shell.exec` and `shell.stream` have the same field.
- The option `isAnswer` of `runCommand` tells the same from the output, for example for a "no" of git.
- The span never holds the list of the arguments, the environment, the working folder or the standard output. An argument can hold a secret.
- The child gets `TRACEPARENT` and `TRACESTATE` of the span. Thus a program that reads them continues the trace.
- A variable of the option `env` wins over them. The `TRACEPARENT` that the host got at its own start does not, because it is of another trace.
- A `TRACEPARENT` of another trace removes the `TRACESTATE` of the host. Give the two variables together to set the state.
- With no SDK, the helpers make no span. The child gets the context of the active span, when it has one.
- Each command is one point of the histogram `shell.command.duration` (`COMMAND_DURATION`), in seconds. A failure has `error.type`.
- The span of `spawnProgram` and of `processes` tells the start. The end of the program is the point and one log record with the trace link.
- A caller with its own span gives it as the option `span` of `spawnProgram` or `spawnProgramSync`. The helper then makes no second span.

#### The registry of the processes

`processes` is one registry for the host process. A caller with its own rules makes a `new ProcessRegistry(options)`:

| Option | What it sets |
|---|---|
| `keepExited` | The count of the records of ended processes that the registry keeps (50) |
| `graceMs` | The time from the signal of `stop` to SIGKILL (5 seconds) |
| `drainMs` | The time that the output pipes get after the end of a stopped process (250 ms) |
| `now` | The clock of the records (`Date.now`) |

- `list` and `get` give copies, so a change of a record does not change the registry.
- A process does not hold the host open, except while a caller waits for it with `waitFor` or `exited`.
- `waitFor` fails when the process ends before the output comes. The error has the last lines of the output, with no known secret.
- `stopAll` gives the count of the processes that ended. A process that is still alive is a log record.

#### The output of a recorded process

`processes.output(id)` gives the end of the output that the registry keeps: the last 64 KiB. Two functions give the output that comes later:

| Function | What it does |
|---|---|
| `subscribe(id, { output, end })` | `output` gets each new piece with its stream (`stdout` or `stderr`) and its bytes. `end` gets the record at the end of the process. The result removes the subscriber. |
| `follow(id, { backlog, signal, maxBufferedBytes })` | It gives an async stream of items: `backlog`, `output`, `dropped` and the last item `end`. |

- The end of the process removes each subscriber, so a subscriber of an ended process does not stay.
- `follow` subscribes when the reader asks for the first item. The end of the process, an abort of `signal` and a reader that stops end the stream and remove its subscriber.
- With `backlog: true`, the first item has the kept output. The kept output and the new output have no gap between them.
- `follow` decodes UTF-8 for each stream, so a character in two pieces stays whole.
- The registry cannot slow the process. When more than `maxBufferedBytes` (1 MiB by default) wait for a slow reader, `follow` drops the oldest pieces and gives a `dropped` item with the number of bytes.

```typescript
import { processes } from "@procedures/shell/command";

for await (const item of processes.follow(id, { backlog: true, signal: ctx.signal })) {
  if (item.type === "output") process.stdout.write(item.text);
}
```

---

## Installation

```bash
npm install @procedures/shell
```

Since 0.2.0, an import of the package registers nothing. To register its procedures in the global registry:

```ts
import "@procedures/shell/register";
```

---

## Architecture

### System Overview

```mermaid
graph TB
    subgraph "Application Layer"
        App[Your Application]
    end

    subgraph "client-shell"
        Run[shell.run<br/>Spawn with args]
        Exec[shell.exec<br/>Shell string]
        Which[shell.which<br/>Find command]
    end

    subgraph "Node.js"
        Spawn[child_process.spawn]
        WhichFn[which / where]
    end

    subgraph "Output"
        Result[exitCode, stdout, stderr,<br/>success, duration]
    end

    App --> Run
    App --> Exec
    App --> Which
    Run --> Spawn
    Exec -->|the system shell| Spawn
    Which --> WhichFn
    Spawn --> Result
```

### Command Execution Flow

```mermaid
sequenceDiagram
    participant App as Application
    participant Shell as client-shell
    participant Node as Node.js
    participant OS as Operating System

    App->>Shell: shell.run({ command: "git", args: ["status"] })
    Shell->>Shell: Validate input
    Shell->>Node: spawn("git", ["status"], options)
    Node->>OS: Execute process
    OS-->>Node: stdout, stderr, exitCode
    Node-->>Shell: Process result
    Shell->>Shell: Build output
    Shell-->>App: { success, stdout, stderr, exitCode, duration }
```

### Dependency Tree

```mermaid
graph TB
    subgraph "CLI Wrapper Packages"
        CLI[client-cli]
        Pnpm[client-pnpm]
        Git[client-git]
        Docker[client-docker]
        Vitest[client-vitest]
        Cue[client-cue]
    end

    subgraph "Foundation"
        Shell[client-shell]
    end

    subgraph "Core"
        Client[client]
    end

    CLI --> Shell
    Pnpm --> Shell
    Git --> Shell
    Docker --> Shell
    Vitest --> Shell
    Cue --> Shell
    Shell --> Client
```

---

## Quick Start

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/shell/register"; // registers its procedures

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

// Run a command with arguments
const result = await client.exec(["shell", "run"], {
  command: "git",
  args: ["status", "--short"],
  cwd: "/path/to/repo",
});

console.log(result.stdout);
// M  src/index.ts
// ?? new-file.ts
```

---

## API Reference

### Procedures Summary

| Path | Description |
|------|-------------|
| `shell.run` | Spawn process with arguments (no shell) |
| `shell.exec` | Execute command string through shell |
| `shell.which` | Find full path to a command |
| `shell.stream` | Run a command with arguments, and give each output line while it runs |
| `shell.parse` | Read a command line into argument lists |
| `shell.estimate` | Estimate the process starts of a command text |
| `shell.words` | Read the words of each call of a program in a command text |
| `shell.lock.read` | Read the owner and the state of a lock file |

---

### shell.run

Spawn a process directly without shell interpretation. **Safer for untrusted input.**

```typescript
interface ShellRunInput {
  command: string;              // Command to run
  args?: string[];              // Arguments (default: [])
  cwd?: string;                 // Working directory
  env?: Record<string, string>; // Environment variables
  timeout?: number;             // Timeout in ms (0 is no limit)
  encoding?: string;            // Output encoding (default: "utf8")
  stdin?: string;               // Input to pipe to stdin
  inheritEnv?: boolean;         // false: no variable of the host except the trace context (default: true)
  operation?: string;           // The operation of the span, for example "install". Never a secret
  answerExitCodes?: number[];   // Exit codes that are an answer: the telemetry has no error
}

interface ShellRunOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
  success: boolean;  // true if the program ended by itself with the exit code 0
  duration: number;  // ms
  // How the command ended. Each field is absent for a program that ended by itself.
  signal?: string;
  timedOut?: boolean;
  timeLimitMs?: number;
  aborted?: boolean;
  truncated?: { stdout: boolean; stderr: boolean };
  stoppedAtLimit?: boolean;
  error?: string;
  errorCode?: string;
}
```

**Example:**
```typescript
await client.exec(["shell", "run"], {
  command: "git",
  args: ["fetch", "--prune"],
  cwd: "/my/project",
  timeout: 60000,
});
```

On Windows, `npm` and `pnpm` are `.cmd` files, and only a shell starts such a file. Start `node` with the script of the tool, or use the package of the tool. `nodeScript()` of `@procedures/shell/cli` finds the script.

---

### shell.exec

Execute a command string through the system shell. Supports pipes, redirects, etc.

```typescript
interface ShellExecInput {
  command: string;              // Full command string
  cwd?: string;                 // Working directory
  env?: Record<string, string>; // Environment variables
  timeout?: number;             // Timeout in ms (0 is no limit)
  shell?: boolean | string;     // Shell to use (default: true)
  maxBuffer?: number;           // Max stdout/stderr buffer
  stdin?: string;               // Input to pipe to stdin
  inheritEnv?: boolean;         // false: no variable of the host except the trace context (default: true)
  answerExitCodes?: number[];   // Exit codes that are an answer: the telemetry has no error
}

interface ShellExecOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
  success: boolean;
  duration: number;
  // How the command ended: the same fields as shell.run
}
```

**Example:**
```typescript
await client.exec(["shell", "exec"], {
  command: "git log --oneline | head -5",
  cwd: "/my/repo",
});
```

---

### shell.which

Find the full path to a command. The procedure reads the folders of `PATH` itself, with the rules of a start of this package. It starts no program. On Windows, it does not look in the working folder.

```typescript
interface ShellWhichInput {
  command: string;  // Command to find
}

interface ShellWhichOutput {
  path: string | null;  // Full path or null if not found
  found: boolean;
}
```

**Example:**
```typescript
const { path, found } = await client.exec(["shell", "which"], {
  command: "node",
});
// { path: "/usr/local/bin/node", found: true }
```

---

### shell.stream

Run a program with its arguments and no shell, and read each output line while it runs. The procedure is a generator. A reader that stops, or an abort, ends the program and the programs that it started.

```typescript
interface ShellStreamInput {
  command: string;              // The program to start
  args?: string[];              // Arguments (default: [])
  cwd?: string;                 // Working directory
  env?: Record<string, string>; // Environment variables
  timeout?: number;             // Timeout in ms (0 is no limit)
  stdin?: string;               // Input to pipe to stdin
  inheritEnv?: boolean;         // false: no variable of the host except the trace context (default: true)
  operation?: string;           // The operation of the span, for example "install". Never a secret
  answerExitCodes?: number[];   // Exit codes that are an answer: the telemetry has no error
}

type ShellStreamItem =
  | { type: "stdout" | "stderr"; line: string }
  | { type: "exit"; exitCode: number; duration: number }; // and the fields of "The end of a command"
```

**Example:**
```typescript
import { shellStream } from "@procedures/shell";

for await (const item of shellStream({ command: "git", args: ["fetch", "--progress"] }, { signal })) {
  if (item.type === "exit") console.log(`exit code ${item.exitCode}`);
  else console.log(item.line);
}
```

---

### shell.parse

Read a POSIX command line, for example a script of a `package.json`, into the argument list of each command. No program starts.

```typescript
const line = await client.exec(["shell", "parse"], {
  command: "tsc -b && node 'my script.js'",
});
// { read: true, commands: [["tsc", "-b"], ["node", "my script.js"]] }
```

The procedure reads plain words, quoted words, a backslash before a character, and lists with `&&`. Each other form can have more than one reading. For such a form, the result has the position and the reason, and no words:

```typescript
await client.exec(["shell", "parse"], { command: "echo $HOME" });
// { read: false, reason: "expansion", at: 5, message: "The shell expands this character: …" }
```

| `reason` | The form |
|----------|----------|
| `expansion` | `$`, a backquote, `~` or a brace outside quotes, and `$` or a backquote in double quotes |
| `glob` | `*`, `?` or `[` |
| `operator` | `;`, a single `&`, a pipe, `(` or `)` |
| `redirect` | `<` or `>` |
| `assignment` | A first word with `=`, for example `A=1 node x.js` |
| `reserved-word` | A first word such as `if`, `!` or `time` |
| `comment` | A word that starts with `#` |
| `line-end` | A line end outside quotes |
| `open-quote` | A quote with no end |
| `escape` | A backslash at a line end or at the end |
| `empty-command` | An empty line, or `&&` with no command on one side |
| `character` | A control character or half of a surrogate pair |

The function `readCommandLine` of `@procedures/shell/command` gives the same result without a client.

---

### shell.estimate

Estimate the process starts of a bash command from its text. No program starts.

```typescript
await client.exec(["shell", "estimate"], { command: "git log | head -3" });
// { starts: 4, programs: 2, forks: 0, exact: true }
```

A builtin alone starts no process. A loop counts its body one time, and the children of a program do not count. The function `estimateStarts` of `@procedures/shell/estimate` gives the same result without a client.

---

### shell.words

Read the words of each call of one program in the text of a bash command. No program starts.

```typescript
await client.exec(["shell", "words"], { command: "git log -3 | head", program: "git" });
// { calls: [["log", "-3"]], exact: true }
```

A name that is an argument, or that is in the text of a quote, is no call. The field `exact` is `false` when some of the calls are not sure, or when too many nested wrappers end the read. The function `readProgramCalls` of `@procedures/shell/estimate` gives the same result without a client.

---

### shell.lock.read

Read a lock file of `@procedures/shell/lock`. The procedure tells what a waiter does with the lock, and it changes nothing. The input `staleMs` is the age after which a waiter removes the lock (2 minutes by default).

```typescript
await client.exec(["shell", "lock", "read"], { path: ".git/push.lock" });
// { state: "none" }
// { state: "held", ageMs: 1200, owner: { pid: 4711, start: 1766480000000, host: "box", at: "2026-12-23T09:00:00.000Z", ticks: 81234, boot: "6f1c…" } }
// { state: "free", ageMs: 1200, owner: { … }, reason: "owner-stopped", why: "its owner, process 4711, stopped" }
```

---

## Lock files

A lock file is a file that one process at a time holds. The entry `@procedures/shell/lock` gives such a lock to the processes of one computer. It registers no procedures.

```typescript
import { withFileLock } from "@procedures/shell/lock";

const policy = { staleMs: 120_000, checkAfterMs: 10_000, pauseMs: 100, tries: 600 };
await withFileLock(".git/push.lock", policy, () => push(), () => new Error("Another process pushes"));
```

- The holder writes its owner record into the file: the process ID, its start time, the computer and the time.
- On Linux, the record also has the start in ticks and the id of the boot. Thus a change of the clock does not free a lock whose owner runs.
- A waiter removes the lock of a stopped process at once. It also removes the lock when a new process has the process ID of the owner.
- A lock older than `staleMs` goes, also when its owner runs. `withFileLock` renews the time of its lock while the work runs, so the work can take longer.
- `acquireLock`, `acquireLockAsync` and `acquireLockUnless` do not renew. With them, make the time longer than your longest work.
- The work gets an `AbortSignal`. It aborts when another process took the lock, for example after a sleep of the computer. Stop the work then.
- The `signal` of the policy ends the wait for the lock. A caller in the line then leaves it.
- A lock of another computer, or a file with another text, has only the rule of its age.
- The end of the work and the exit of the process remove the lock. A holder removes only a file with its own record.
- A removal that fails is tried again until the file goes.
- A lock path that is a folder, a pipe or a link to no file gives the error `ERR_LOCK_NO_FILE`. A file that is too long for a lock gives `ERR_LOCK_TOO_LARGE`. The file stays.

| Function | What it does |
|---|---|
| `withFileLock(file, policy, work, busy)` | It does `work` while this process holds the lock. The callers of one process stand in one line. |
| `ownsLock(file)` | It reads the lock file, and it is true when this process is its owner. Call it just before a write under the lock. |
| `acquireLockAsync(file, policy)` | It waits for the lock. It gives the text of the lock, or null when the tries end. |
| `acquireLockUnless(file, policy, done)` | It does the same, and it stops the wait when `done()` is true. |
| `acquireLock(file, policy)` | It gives the steps of the wait as a generator, for a caller that must be synchronous. |
| `releaseLock(file, text)` | It removes the lock that this process holds. It gives `false` when the removal failed and a later try follows. |
| `readLock(file)`, `judgeLock(found, policy)` | They read a lock, and tell what a waiter does with it. |

With an SDK of OpenTelemetry, the lock files give these signals in the scope `FILE_LOCK_SCOPE` (`@procedures/shell/lock`):

- Each wait is a point of the histogram `procedure.file_lock.wait.duration`. Its attribute `procedure.file_lock.outcome` is `held`, `timeout`, `abandoned` or `error`.
- A wait with a pause is a span `file_lock.wait`. A free lock gives no span.
- The removal of the lock of another holder is the log record `procedure.file_lock.freed`, with the reason and the age.
- A removal that fails is the log record `procedure.file_lock.kept`.
- A lock that another process took while the work ran is the log record `procedure.file_lock.lost`.
- The span and the record have the base name of the file, and no signal has its folder.

---

## Use Cases

### Building CLI Wrappers

A CLI wrapper package (gh, npm, pnpm, docker, `cli.run`) defines its runner with `defineCliTool()` of `@procedures/shell/cli`. Each command goes as an argument list to `shell.run`, through `ctx.client`, so the host applies its rules to the nested call. `packages/documentation/SERVER-LAYERS.md` ("The run path of a CLI wrapper") gives the reasons.

```typescript
import { cliToolOutputSchema, defineCliTool } from "@procedures/shell/cli";

const docker = defineCliTool({ name: "docker" });

// In a handler: a value that starts with "-" is refused, and no shell runs
const result = await docker.run(["ps", "--filter", docker.arg("filter", input.filter)], { cwd: input.cwd }, ctx);
// result: { exitCode, stdout, stderr, success, duration } and the fields of "The end of a command",
// the shape of cliToolOutputSchema("docker")
```

- `run` and `runJson` give a failed result and do not throw. `output` and `json` throw the error of the tool.
- `stream` gives each output line while the program runs, then one `exit` item with the exit code. It uses `shell.stream`, and the program ends when the reader stops.
- `output` and `json` also throw for a command that something stopped, when it exited with 0 or gave a part of its JSON. They throw for an output that `shell.run` cut at its limit too. Their `CliToolError` has the cause in `end`, for example `end.timedOut`.
- `answerCode(result)` gives the exit code only for a program that ended by itself. `commandFailure(what, result)` makes a `CliToolError` with the cause in its words.
- `resolve` finds the program at each command. `nodeScript()`, `execPathProgram()` and `findInPath()` help to find a script of a `.cmd` file.
- `buildArgv()`, `parseJsonDocument()` and `parseJsonOutput()` build an argv and read JSON output.
- `parseNdjson()` reads a program that writes one JSON document on each line. It always gives a list, and the count of the bad lines.

#### The telemetry of a CLI tool

With an SDK of OpenTelemetry, each command of a tool of `defineCliTool()` gives a span and a point of a histogram. A failure also gives a log record. The scope of the three is `CLI_TOOL_SCOPE` (`@procedures/shell/cli`).

```typescript
const pnpm = defineCliTool({
  name: "pnpm",
  operation: (args) => args.find((arg) => !arg.startsWith("-")), // the operation of the span and the metric
  answerExitCode: (exitCode, args) => exitCode === 1 && args[0] === "outdated", // an exit code that is an answer
  attributes: { "procedure.pnpm.lease": false }, // more attributes of the span, the point and the record
});
```

- The span has the kind `CLIENT`. Its name is the tool and the operation, for example `pnpm install`, or the tool alone.
- The span has `process.executable.name` (the tool), `process.command` (the file name of the program), `process.exit.code` and `procedure.cli.operation`.
- The nested `shell.run` call runs in the span. Thus the span of the program, from `runCommand`, is its child.
- A failure adds `error.type` and the status `ERROR`. The value is the exit code, the cause of a stop (`timeout`, `aborted`, the signal), or the code or class of the error.
- An exit code that `answerExitCode` accepts is not a failure. The tool does not ask it for a stopped command. The nested `shell.run` call gets these codes, from 1 to 255, in `answerExitCodes`.
- A command under the lease of a job (`jobLeaseInterceptor` of `@procedures/client`) also has `procedure.cli.leased`.
- The histogram `procedure.cli.duration` (`CLI_TOOL_DURATION`) gives the duration in seconds. Its points have the tool, the operation, `error.type` and the attributes of the option `attributes`.
- The count of the points gives the rate. The points with `error.type` give the errors.
- A failure also gives a log record with the event name `procedure.cli.failure`, the severity `ERROR` and the trace context of the span.
- The span, the point and the record do not hold an argument, the environment, the working folder, the output or the text of an error. The first line of the error is in the span of the program.
- With no SDK, the tool makes no telemetry.

The tests of a wrapper use `fakeShell(results)` of `@procedures/shell/testing`:

```typescript
import { fakeShell } from "@procedures/shell/testing";

const shell = fakeShell([{ stdout: "[]" }, { exitCode: 1, stderr: "not found" }]);
const registry = createRegistry(shell.module, dockerModule); // the first module of a name counts
// or, for a handler that a test calls directly: { client: shell.client }
expect(shell.args()).toEqual(["ps"]);
```

The fake `shell.which` has no answer of the real host. Give the answers in the option `which`, for example `fakeShell([], { which: { docker: "/usr/bin/docker" } })`. Without them, it throws.

### Checking Command Availability

```typescript
async function ensureGitAvailable() {
  const { found } = await client.exec(["shell", "which"], { command: "git" });
  if (!found) {
    throw new Error("Git is not installed or not in PATH");
  }
}
```

### Piping Commands

```typescript
// Using shell.exec for pipes
const result = await client.exec(["shell", "exec"], {
  command: "cat package.json | jq '.dependencies'",
  cwd: "/my/project",
});
```

---

## Cross-Platform Notes

### shell.which Behavior

| System | Folders | Files |
|---|---|---|
| Linux, macOS | The absolute folders of `PATH` | A file that this user can execute |
| Windows | The absolute folders of `PATH`, and never the working folder | The name with each extension of `PATHEXT` |

### shell.run vs shell.exec

| Feature | shell.run | shell.exec |
|---------|-----------|------------|
| Shell interpretation | No | Yes |
| Pipes & redirects | No | Yes |
| Argument safety | Safer | Less safe |
| Use case | Known commands | Shell scripts |
| Platform quoting | Handled | Manual |

---

## Integration

### With Other Packages

```mermaid
graph TB
    subgraph "High-Level"
        Lib[client-lib<br/>lib.refresh]
    end

    subgraph "Mid-Level"
        Git[client-git<br/>git.commit]
        Pnpm[client-pnpm<br/>pnpm.install]
    end

    subgraph "Foundation"
        Shell[client-shell<br/>shell.run]
    end

    Lib --> Git
    Lib --> Pnpm
    Git --> Shell
    Pnpm --> Shell
```

### With MCP (Claude)

When using the MCP server with bundle-dev, Claude has access to shell.* procedures:

```
User: "Which files changed in /my/project?"
Claude: [Uses shell.run with command: "git", args: ["status", "--short"]]
```

---

## Requirements

- **Node.js** >= 22
- **Dependencies:**
  - `@procedures/client`
  - `zod` ^4.6.5

---

## License

MIT
