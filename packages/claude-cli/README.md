# @procedures/claude-cli

[![npm](https://img.shields.io/npm/v/@procedures/claude-cli?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/claude-cli)

```sh
npm install @procedures/claude-cli @procedures/client
```

The Claude Code CLI as procedures, with argv and no shell. The package has two ways to run the CLI:

- A turn that writes to a file: a host starts the turn, follows the file, gets normalised events and can stop the turn.
- That turn continues when the host stops, and a new host continues to read it.
- A run that the host waits for. The host gives the prompt on stdin, and gets each event, then the record.

A host registers the procedures with `createRegistry(claudeCliModule)`, or with `import "@procedures/claude-cli/register"` for the global registry. The package root and `./module` register nothing.

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `claude.start` | It starts one turn as a detached process, and gives the process id and the output file. | reads `fs`, `network` and `process`, writes `fs`, `network`, `process` and `jobs` |
| `claude.read` | It reads the new events of a turn from a byte offset, and gives the offset for the next read. | reads `fs` and `jobs` |
| `claude.follow` | It streams the events of a turn until the result, or until the process ends without a result. | reads `fs` and `jobs` |
| `claude.cancel` | It stops the process tree of a turn by its process id. | reads and writes `jobs`, destructive |
| `claude.run` | It runs the CLI to its end, and gives the record of the run. | reads and writes `fs`, `network` and `process` |
| `claude.stream` | It runs the CLI, and streams each event, then the record of the run. | reads and writes `fs`, `network` and `process` |

- The agent of a turn can read and change files, start programs and use the network. So `claude.start` writes `process`.
- `claude.cancel` stops the process tree of the id that it gets. Give it only to callers that you trust.
- `claude.follow` declares `stream: { unbounded: true }`, because a turn has no time limit.

```ts
import "@procedures/claude-cli/register";

const turn = await client.call(["claude", "start"], { prompt: "Summarise the open issues", cwd: "/work/project" });
for await (const { event } of client.stream({ service: "claude", operation: "follow" }, { outputFile: turn.outputFile, pid: turn.pid })) {
  if (event.type === "text") console.log(event.text);
  if (event.type === "result") console.log(event.sessionId, event.costUsd);
}
```

## The turn

`startTurn(options)` starts this command, with argv and not through a shell:

```sh
claude [executableArgs] -p --output-format stream-json --verbose [args]
```

- The prompt goes into a file, and the process reads it on stdin. The output and the errors go into the output file. The process appends to that file.
- The process is detached, with no console window. On POSIX it has its own process group. The host holds no pipe to it, so a restart of the host does not stop it.
- `args` holds the other arguments of the CLI, for example `["--resume", sessionId]`, `["--model", name]` or `["--allowedTools", "Read"]`.
- The function `startTurn` gives the full environment of the process in `env`. The default is the environment of the host. Remove the secrets that the turn does not need.
- The input `env` of `claude.start` adds variables to the environment of the host.
- The result has `pid`, `outputFile`, `promptFile`, `offset` (the start of this turn in the output file), `command`, `args` and `startedAt`. Keep `pid`, `outputFile` and `offset` to read or stop the turn later.

## The run

`runClaude(options)` starts the CLI through `streamCommand` of `@procedures/shell`:

- The process gets the arguments as argv, not through a shell. The prompt goes to stdin, so it is not an argument at any time.
- `timeoutMs` and `signal` stop the process tree. When the reader stops early, the process tree also stops.
- The command is a span with the attributes `process.executable.name`, `process.pid` and `process.exit.code`. The span has no argument and no prompt.
- Each line of stdout gives its events. Each line of stderr gives a `log` event.
- The last item is the record of the run. `runClaudeToEnd(options)` gives the record and the list of the events.

### The options

`buildClaudeCommand(options)` gives the argument list and the environment of a run. It is pure, and it throws a clear error for a value that the CLI refuses.

| Option | The flag |
|---|---|
| `print`, `outputFormat`, `verbose` | `-p --output-format stream-json --verbose` (the default) |
| `sessionId`, `resume`, `forkSession` | `--session-id <uuid>`, `--resume <id>`, `--fork-session` |
| `model`, `effort`, `name` | `--model`, `--effort`, `--name` |
| `maxTurns`, `maxBudgetUsd` | `--max-turns`, `--max-budget-usd` |
| `mcpConfig`, `strictMcpConfig`, `settings` | `--mcp-config`, `--strict-mcp-config`, `--settings` |
| `permissionMode`, `allowedTools`, `disallowedTools`, `addDirs` | `--permission-mode`, `--allowedTools`, `--disallowedTools`, `--add-dir` |
| `appendSystemPrompt`, `includePartialMessages`, `includeHookEvents`, `noSessionPersistence` | the flag of the same name |
| `env` | no flag: the variables go to the environment of the process |

- A value of one flag that starts with `-` goes in the form `--flag=value`. A value of a list cannot start with `-`.
- `sessionId` with `resume` needs `forkSession`.
- The run needs the format `stream-json` in print mode, because the parser reads only that format.

### The record

`createRunRecorder()` and `runRecord(events, end)` give the record of a run:

| Field | What it holds |
|---|---|
| `exitCode`, `signal`, `timedOut`, `aborted` | the end of the process |
| `finished`, `isError`, `subtype` | the result line. A run with no result, an exit code that is not 0, a time-out or an abort is an error. |
| `sessionId`, `model` | the session for the next `resume`, and the model of the init line |
| `turns`, `durationMs`, `costUsd`, `stopReason` | the result line. `costUsd` is the estimate of the CLI. |
| `tokens` | `input`, `output`, `cacheRead` and `cacheCreation` |
| `toolCalls`, `refusals` | the tool calls, and the calls that the permission rules refused |
| `text`, `errors`, `logs` | the final text, the errors, and the last 20 lines that were not JSON |

A refusal joins the line `permission_denied`, which gives the reason, with the list `permission_denials` of the result, which gives the input.

### The stream of chunks

`parseClaudeStream(chunks)` reads a stream of chunks, for example the stdout of the CLI, and gives each event when its line is complete. `createClaudeStreamParser()` gives the same parser with `push(chunk)` and `end()`. A chunk can end in the middle of a line or of a character.

## The events

`normalizeLine(line)` turns one line of stream-json into zero or more events. It is pure. The output file keeps each line unchanged, so a new version of the normaliser can read an old turn again.

| Event | The fields |
|---|---|
| `meta` | `subtype`, `sessionId`, `model`, `cwd`, `tools`, `permissionMode`. The line `permission_denied` also gives `toolName`, `toolUseId`, `reason` and `reasonType`. |
| `text` | `text`: a text block of the assistant |
| `text-delta` | `text`: a part of a text block, with `--include-partial-messages` |
| `thinking` | `text`: a thinking block. The CLI gives empty thinking blocks in `-p` mode, and the normaliser drops them. |
| `tool-use` | `id`, `name`, `input` |
| `tool-result` | `toolUseId`, `output` (as text), `isError` |
| `result` | `subtype`, `isError`, `text`, `sessionId`, `costUsd`, `durationMs`, `turns`, `usage`, `errors`, `stopReason`, `refusals` |
| `log` | `text`: a line that is not JSON. The CLI writes its errors and warnings as text. |
| `error` | `message`: the follow gives it when the process ends without a result. |

`preview(value, max)` gives a short text of a value, for a list of tool calls.

## Read and follow

- `readTurn({ outputFile, offset, pid })` reads the complete lines after `offset`. A partial last line stays for the next read. When the process has ended, the function also reads a last line without a line end.
- Each event has the byte offset after its line. Keep that offset, and a new host continues from it.
- `followTurn(options)` reads the file again every 250 ms (`pollMs`). It stops after the `result` event. When the process has ended without a result, it gives an `error` event and stops.
- Without `pid`, only the result or the signal stops the follow.

## Cancel

`cancelTurn(pid)` stops the process tree of a turn, also a turn that a previous host started.

- On Windows, it starts `taskkill /T /F /PID <pid>` through `runCommand` of `@procedures/shell`.
- On POSIX, it sends `SIGTERM` to the process group, then to the process when the group does not exist.
- It refuses the ids 0 and 1, and the ids of the host and its parent. A process that has ended gives `stopped: false`.

## The claude program

`findClaude(options)` uses the first of these:

1. The option or the input `executable`.
2. The environment variable `CLAUDE_BIN` of the host.
3. The `PATH`: `claude`, or `claude.exe` on Windows.
4. The folders of the native installer: `~/.local/bin` and `~/.claude/local`.

A batch file (`claude.cmd`) does not start without a shell. On Windows, use the native `claude.exe`, or give `node` as `executable` and the path of `cli.js` in `executableArgs`.

## The root of the files

A host with a root (`mark --fs-root`, `procedure-server --fs-root`, `MCP_FS_ROOT`) refuses `claude.start`, `claude.run` and `claude.stream`. It starts the claude program, and the agent of the turn reaches each folder. `claude.read` and `claude.follow` read only an output file in the root. `claude.cancel` reaches no file.
