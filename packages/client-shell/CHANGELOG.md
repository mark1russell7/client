# @procedures/shell

## 0.79.0

### Minor Changes

- a3cf3ce: Correct many small rules of the shell package. This is a MINOR step: some calls that worked before now fail or give another result.
  
  These changes can need a change of a caller:
  
  - `programCalls` and `readProgramCalls` also give a program that a wrapper starts: `sudo git`, `env git`, `xargs git`, `eval "git a"`, `sh -c 'git a'`. A guard sees more calls than before. To keep a rule for the direct calls only, compare the first word of the command. `eval "$COMMAND"` is a possible call of each program, with `exact: false`.
  - An output limit that is `NaN` or negative is refused. The numbers of a lock policy have the same rule. Use `Infinity` for no limit.
  - `runMark` gives another mark at each call. A host that needs the mark two times keeps the first one.
  - `createLineSplitter` and `streamCommand` refuse a `maxLineLength` that is less than 1 or `NaN`.
  - `stopAll` counts only the processes that ended. For the count of all the stops, count the records with the status `running` before the call.
  - The fake `shell.which` of `fakeShell` throws when the test gives no answers in the option `which`. Give the option the answers that the test needs.
  - A command text for `shell.parse`, `shell.estimate` and `shell.words` has a limit of 1 MiB (`MAX_COMMAND_TEXT`). Divide a longer text, or use `readProgramCalls`, which has no limit.
  - `runJson` of a CLI tool does not fail when the `parse` function of the caller fails by itself. The result has the error text in `dataError`, and no `data`. A caller that needs the error reads `dataError`.
  
  These changes are new:
  
  - `withFileLock` renews its lock while the work runs, and it gives the work an `AbortSignal` that tells of a lost lock. The `signal` of the policy ends the wait.
  - `new ProcessRegistry(options)` takes the count of the records, the grace, the drain and the clock.
  - `shell.run` and `shell.stream` take `operation`, the name of the operation for the span. The runner of `defineCliTool` gives it.
  - `parseNdjson` reads an output with one JSON document on each line.
  - `shell.run`, `shell.exec` and `shell.stream` take `inheritEnv`.
  
  `node.logs` also removes the short escape codes, for example the choice of a character set. The function is the new export `stripAnsi` of `@procedures/shell/command`.

### Patch Changes

- cfec49f: Each form of a command has the same start, the same telemetry and the same end, and a lock file tells more about its owner.
  
  - An error that `spawn` throws is the result of the command, for example for a NUL character, an argument that is too long or no free file descriptor. Before, `streamCommand`, `execProgram` and `processes` threw it, or the process ended.
  - An `input` stream that fails stops the program. The result has the new field `inputError`. Before, the call did not end.
  - `streamCommand` has the option `highWaterLength`: the limit of the lines that wait for the reader, in characters. A limit that is less than 1 or `NaN` is refused.
  - `spawnProgram`, `spawnProgramSync`, `execProgramSync` and `processes` give the program the trace context, and they make a span. Each command is a point of the new histogram `shell.command.duration`. The end of a program that the caller keeps is a log record.
  - A child gets no `TRACESTATE` of another trace, also when the caller chose its `TRACEPARENT`.
  - `waitFor` of `processes` tells the reason of a failed start.
  - A host with two copies of this package, or with `signal-exit`, ends at SIGINT, SIGTERM and SIGHUP. Before, each handler waited for the other one, and the host did not end.
  - `shell.which` reads the folders of `PATH` itself and starts no program. It also works on a host with no program `which`.
  - The owner record of a lock has the start in ticks and the id of the boot on Linux. A change of the clock does not free the lock of a live owner.
  - A removal of a lock that fails is tried again, and `releaseLock` tells it. A lock path that is a folder, a pipe or a long file gives an error with a code. Before, a pipe stopped the process.
  - A lock path that is a link to no file gives the error `ERR_LOCK_NO_FILE` at once. A removal lock that is such a link goes after 10 seconds, as each old removal lock does. Before, each of them blocked the process for ever.
  - New functions: `didNotStart`, `whichProgram`, `pathFolders` and `isProgram`.
  - `programNotFound` reads the field `errorCode` of a result first.
  
  These points are deprecated, and a later version changes each of them:
  
  - A working folder that does not exist gives ENOENT, as a program that is not there. A later version gives the code `ERR_NO_WORKING_FOLDER`.
  - `programNotFound` reads the text of a result that has no `errorCode`. A later version reads only the code.
  - Each value of the `env` of a `CommandSpan` is a text. In a later version, a value can be undefined, which removes the variable of the host.
  - The second argument of `shellWhich` has no effect. A later version does not have it.
  
  PATCH: repairs and new optional exports, before 1.0.0.
- 8222ce9: `@procedures/speech` says a text with a local voice engine, and `@procedures/shell` gives a stream the input of its program.
  
  - **`speech.say`** streams the sound of each sentence as a WAV file, while the engine makes the next one. The first engine is Piper, as a program of its own.
  - The engine stops when the reader stops or the call aborts, so a person can mute the voice.
  - The text goes only to the standard input of the engine. The package puts it in no argument, span, metric or log record.
  - `findVoiceEngine()` tells if the host has the engine and a voice. The histogram `procedures.speech.say.delay` has the wait for the first sound.
  - **`shell.stream`** takes `stdin`, as `shell.run` does.
  - **`defineCliTool()`** has `stream()`: the lines of a command while it runs, with the span, the metric and the log record of each other command.
  
  PATCH: new exports and optional inputs, before 1.0.0. Each call of today operates as before. The type `CliTool` is the same: `defineCliTool()` gives the new type `StreamingCliTool`, which extends it.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

## 0.78.1

### Patch Changes

- 3af6331: The readers of `@procedures/shell/estimate` have one tokenizer, and they count each program of a command text.
  
  - The tokenizer knows quotes, also `$'...'` and `$"..."`, comments after an operator, arithmetic, here-strings, here-documents, `case`, `[[ ]]` and arrays. Two less-than signs in a quote, in a comment or in arithmetic start no here-document.
  - A substitution in the body of a here-document counts, when the end word has no quotes. A name in quotes counts as a name: `"git" log` is a call of `git`.
  - For a form that the tokenizer does not know, the readers hide no text after it. They count too many calls, not too few. The new field `exact` of `estimateStarts`, `shell.estimate` and `shell.words` is then `false`.
  - A name that bash makes at run time, for example `$TOOL a`, reads as a call of each program that it can be.
  - `maskHeredocs` keeps the length of the text and the line of the end word. The lines of a body are lines of spaces. Before, they were empty lines.
  - A backslash in the name of a flag goes away, as in bash: `commandWords` gives `--force` for `\--force` and for `--fo\rce`. A guard that compares the flag missed it before.
  - A redirection ends the word before it. `commandWords` gives `--force` and `>log` for `--force>log`. Before, they were one word.
  - After a form that the tokenizer does not know, the words of a quote or a bracket come one more time at the end of the words of a call.
  - New functions: `readCommandText` gives the two masks of a text with `exact`, and `readProgramCalls` gives the calls with `exact`.
  
  PATCH: repairs and new optional exports, before 1.0.0.
- Updated dependencies
  - @procedures/client@0.77.3

## 0.78.0

### Minor Changes

- 0403197: A command that is stopped ends in time, and its result tells how it ended.
  
  **The end.** `runCommand`, `streamCommand` and `execProgram` have one shared end, `endCommand`. At a time limit, an abort or an output limit, the process group gets SIGTERM. After a grace, each process that is alive gets SIGKILL. Then the output pipes close, and the call settles. The option `killGraceMs` sets the grace (5 seconds by default). Before, a program that ignored SIGTERM held the call. On Windows, `taskkill /T /F` ends the tree at once, with no grace.
  
  **The result.** The results of `runCommand`, `streamCommand`, `shell.run`, `shell.exec`, `shell.stream` and `defineCliTool` have the same fields: `signal`, `timedOut`, `timeLimitMs`, `aborted`, `truncated`, `stoppedAtLimit`, `error` and `errorCode`. A program that ended by itself has none of them. The new functions `answerCode`, `stopWords`, `endWords`, `outcomeOf` and `commandFailure` read them.
  
  This is a MINOR version before 1.0.0, because these changes can break a caller:
  
  - `output()` and `json()` of a CLI tool throw for a stopped command, also when it exited with 0. They also throw when `shell.run` cut the output at its limit. `CliToolError` has the cause in `end`. `success` is false for such a command. To accept the partial output, call `run()` and read its fields.
  - `execProgram` fails for a program that a stop ended, also when it exited with 0. The field `code` is null at a time limit. The error has `timedOut`, `aborted` or `truncated`.
  - `execProgram` starts its program in a process group of its own, so a stop reaches the programs that it started. A program that reads from the terminal needs `detached: false`.
  - A tool does not ask `answerExitCode` for a stopped command. In your own code, replace a test of `exitCode === 1` with `answerCode(result) === 1`.
  - A `timeout` of 0 is no limit in each form. A negative number and `NaN` start nothing and give an error. A limit of more than 24.8 days holds. Before, it stopped the program after 1 ms.
  - At SIGINT, SIGTERM or SIGHUP, a host with no handler of its own gives each program that signal and 5 seconds. Before, each program got SIGKILL at once, and git left its lock file. The result of such a program has the `signal` and `success: false`, also when it exited with 0.
  - In `fakeShell`, a result with `signal`, `timedOut`, `aborted` or `error` has `success: false`.
  
  Also new:
  
  - `execProgram` has a span as `runCommand` has. The span of a stopped command has the cause in `error.type`, with the new values `output_limit` and `output_error`, and the signal in `shell.command.signal`.
  - `sweepRun` of `/leftovers` knows a process by its id and its start time. It ends a process whose parent ended in the meantime, and sends no signal to a new process with the same id.

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.2

## 0.77.0

### Minor Changes

- ffefde2: The span of a command tells more about a failure, and it still has no list of the arguments.
  
  - Its name is the program and its subcommand, for example `git push`. The subcommand comes from a closed list of each program.
  - The status of a failed command has the first line of its error output, with the known secrets removed. The new option `secrets` of `runCommand` and `streamCommand` names more secrets.
  - The new option `answerExitCodes` names the exit codes that are an answer. The span of such a command has no error. `shell.run`, `shell.exec` and `shell.stream` have the field too, and a tool of `defineCliTool()` gives it from its `answerExitCode`.
  - The git commands of `@procedures/git` give their subcommand and their error output to the span. A conflict of `git merge-file` is an answer. The check of a shared checkout reads the command after `--config-env`, `--attr-source` and `--super-prefix`.
  
  To move: a query that filters on the span name `git` finds no span now. Filter on the attribute `process.executable.name`, which stays the same. An object that you make as a `CommandSpan` needs the new method `stderr`.

### Patch Changes

- 06c78a4: Add the procedure `shell.words`: the words of each call of one program in the text of a bash command. `@procedures/shell/estimate` gets its functions `programCalls` and `commandWords`. `maskQuotes` gives a text of the same length as the command, also for a comment. So an index of the masked text is an index of the command.
- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- 539495b: Add the procedure `shell.estimate`, the call form of `estimateStarts`. The `hasOwner` rule of `@procedures/shell/leftovers` also gets the cgroup of the sweep, so a runner in a job of a queue ends the processes of its own job.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 4bf7336: A "no" of git is an answer, and it gives no error in the telemetry.
  
  - `runCommand` has the new option `isAnswer`. It tells if an exit code that is not 0 is an answer of the program. Then the span has no error.
  - The new entry `@procedures/git/ask` has `askGit`. It gives `yes` with the output, `no`, or `fault` with the cause.
  - The predicates, for example `git.hasLocalCommits`, give no failed span for a branch with no upstream or a folder that is no checkout.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- 105a502: `@procedures/shell/command` gets `OutputLimitError`, `withinLimit` and `readWithin`: an output that Node cut at its limit is an error that names the program. The new entry `@procedures/shell/estimate` estimates the process starts of a bash command from its text. The new entry `@procedures/shell/leftovers` ends the processes that a job left, by a mark in their environment, with a span for each sweep.
- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- a631fca: The diagnostics of these packages are log records with the trace context, and they do not go to the console.
  
  - `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
  - The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
  - `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
  - The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
  - `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
  - The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.
  
  A patch: no export and no type changes.
- a631fca: `shell.run` takes `stdin`, a text that the program reads from its standard input, as `shell.exec` already does. A tool of `defineCliTool` gives it with the option `stdin`. So a wrapper can give a document to a program with no temporary file.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- 17acd86: Tools that commit to a checkout, push and merge pull requests get their functions from the packages.
  
  `@procedures/shell`: the new entry `./lock` has lock files with an owner record. A lock of a stopped owner goes away, and a wait has a time limit. The new procedure `shell.lock.read` tells if a lock is held.
  
  `@procedures/git`: the new procedures are `git.objects.read` (many objects with one start of git), `git.mergeFile` (a merge of three texts), `git.sharedTree.check` (is a git command safe in a checkout that others use?) and `git.merge.probe` (the merge test of a pull request in a bare cache). The new entries are `./objects`, `./work-files`, `./network`, `./shared-tree` and `./merge-probe`.
  
  `@procedures/gh`: the new procedure `gh.run.waiting` gives the runs of a workflow that a merge can cancel. The new entries are `./release-runs`, `./read-fault` and `./calls`.
  
  Waits, merges and calls have spans, metrics and log records with the API of OpenTelemetry. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- c8c697b: A procedure can declare the resource model of its job in `metadata.job`: the kind, the inputs that change its memory, and the package filter. `jobCallOf()` gives the typed call of an invocation from that model.
  
  The new `jobLeaseInterceptor()` runs the commands of such a procedure under a lease of the host. `headroomLease()` gives the leases of headroom, which predicts the memory, waits for room and records the peak. A host with no interceptor runs each command as before.
  
  The tools of `defineCliTool()` and `vitest.run` put the lease before their program. A command under a lease has the attribute `procedure.cli.leased`. The procedures `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.update`, `vitest.run`, `vitest.coverage` and `docker.build` have a model.
  
  A PATCH, as the rule for 0.x gives for a new feature.
- 20898a9: `renderScreenshot` and `renderScreenshotBytes` give the page the width that `size` asks for. Before, the flag `--window-size` set the size, and a page of 390 px had the layout of approximately 500 px, because the window of a browser has a minimum width. The size comes from the Chrome DevTools Protocol, as for `session.screenshot`.
  
  New, with the old behavior as the default: the option `launcher` of a screenshot, the options `budget` and `errorPage` of `session.screenshot`, and one command span for each browser of a session. A session keeps the scale of the flag `--force-device-scale-factor`. `@procedures/shell/command` exports `startCommandSpan` for a program that a package starts with `spawnProgram`.
  
  Deprecated: `screenshotArgs`, and the option `runner` of a screenshot. With `runner`, the flags still set the size.
- 20898a9: A reader of a POSIX command line that starts no shell.
  
  - The new function `readCommandLine` gives the argument list of each command of an `&&` list. It reads plain words, quoted words and a backslash before a character. For each other form it gives the position and the reason, and no words.
  - The new procedure `shell.parse` gives the same result. It starts no program and reads no file.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- 6ec35b3: Each command of a CLI tool of `defineCliTool()` gives telemetry with an SDK of OpenTelemetry. It gives a span of kind `CLIENT` with the process attributes. It gives a point of the histogram `procedure.cli.duration`. A failure also gives a log record with the trace context. The nested `shell.run` call runs in the span. No span, point or record holds an argument, the environment, the working folder, the output or the text of an error. The new options `operation`, `answerExitCode` and `attributes` of `defineCliTool()` are optional. The new exports `CLI_TOOL_SCOPE`, `CLI_TOOL_ATTRIBUTES`, `CLI_TOOL_DURATION`, `CLI_TOOL_DURATION_BUCKETS`, `CLI_TOOL_FAILURE_EVENT` and `cliToolErrorType` name the telemetry. The pnpm commands give the pnpm command as the operation, and the attribute `procedure.pnpm.lease`. Exit code 1 of `pnpm.outdated` is an answer, not a failure. The new exports `PNPM_LEASE_ATTRIBUTE`, `PNPM_OPERATIONS` and `pnpmOperation` name them. `@procedures/shell` needs `@opentelemetry/api` 1.10 or later, for the logs API. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Minor Changes

- 51b59ce: Tracing is a default of the procedures host, and each command of `@procedures/shell` is a span.
  
  - `createProcedureHost()` adds `tracingInterceptor` as its outermost interceptor. With an SDK of OpenTelemetry, a host call is a `SERVER` span, and a nested call is an `INTERNAL` span.
  - The option `tracing: false` of `createProcedureHost()` and `createPeer()` turns the default off.
  - A policy can already have a tracing interceptor that makes spans. Then the host adds no second one, so a call keeps one `SERVER` span.
  - `makesApiSpans(interceptor)` of `@procedures/client` tells if an interceptor makes spans of the OpenTelemetry API.
  - `runCommand` and `streamCommand` make one span for each program. Its name is the program name.
  - The span has `process.executable.name`, `process.pid` and `process.exit.code`. A failure adds `error.type` and the status `ERROR`.
  - The span never holds an argument, the environment, the working folder or the output.
  - The child gets `TRACEPARENT` and `TRACESTATE` of the span. A variable of the option `env` wins over them.
  - With no SDK, the host and the helpers make no span.
  
  The SemVer rule: a new default that adds spans changes the behaviour. Before 1.0.0, a break raises MINOR.
  
  To migrate, remove a tracing interceptor that the app adds by hand, or keep it. The host does not add a second one. Set `tracing: false` to keep the old behaviour.

### Patch Changes

- 9cfa8af: The new package `@procedures/speech` gives the text of a recording with a local speech engine. The first engine is `whisper-cli` of whisper.cpp. The procedure `speech.transcribe` starts the engine as argv through `shell.run`, with no shell. It gives a transcript as data: each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1. The confidence is the mean probability of the word tokens of the segment.
  
  The entry `@procedures/speech/parse` has the pure parts for a browser: the parser of the full JSON output of whisper.cpp (`parseWhisperJson`), the merge of one track for each speaker by time (`mergeTracks`) and the text of a transcript (`transcriptText`). The search finds the engine (`WHISPER_CLI_EXE`, `WHISPER_CPP_DIR`, the install paths, the `PATH`) and the model files (`WHISPER_MODEL_DIR`, the folders of the host, the `models` folders next to the engine).
  
  The search for the program of a local engine moved from `@procedures/ocr` to `@procedures/shell/cli`: `findProgram`, `requireProgram`, `programCandidates`, `programFilesFolders`, `programNotFound`, `HOMEBREW_FOLDERS` and the error `ProgramMissingError`. `@procedures/ocr` gives the same names as before, and `OcrToolMissingError` now extends `ProgramMissingError`.
- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2

## 0.70.1

### Patch Changes

- 1aff15d: `runCommand` has three new options, and its `input` can be a stream. The option `stdoutTo` writes the bytes of stdout to a writable stream, not to the result. While the stream is full, the helper does not read the pipe, so the program waits in its next write. The helper ends the stream, and the result comes after the stream finishes. At an error of the stream, the helper stops the process tree, and the result has `outputError`.
  
  The option `onLimit: "stop"` stops the process tree at once when an output stream passes `maxOutputBytes`. The result then has `stoppedAtLimit: true`. The default `onLimit: "keep"` keeps the old behavior. A gate that hashes a large output uses `stdoutTo`, so the output is not one buffer in memory.
  
  The option `input` of `runCommand` also takes a readable stream, as the option `input` of `streamCommand` does. The helper pipes the stream to stdin, and the end of the stream ends stdin. The helper does not end or destroy the stream.
  
  The option `maxStdoutBytes` gives stdout its own limit. The default is `maxOutputBytes`. So an output of 500 MB goes to a file through `stdoutTo`, and stderr keeps a limit of 64 MiB in memory.
- @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0

## 0.69.10

### Patch Changes

- cce6d48: The new option `inheritEnv` of `runCommand`, `streamCommand` and `ProcessRegistry.start` sets the environment of a child. With `inheritEnv: false`, the child gets only the variables of `env`, and no variable of the host. The default `true` keeps the old behavior: `env` adds to the environment of the host. A gate that starts the code of others uses it, so the output of a run does not depend on the variables of the host. On Windows, libuv also copies the variables that each program needs.
- @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13

## 0.68.12

### Patch Changes

- 382be9d: The entry `@procedures/shell/command` exports its line splitter, and `streamCommand` takes a stream as stdin.
  
  - `createLineSplitter(options)` splits chunks of output into lines, as `streamCommand` does. A line ends at `\n` or `\r\n`. A character that a chunk cuts waits for the next chunk. A line longer than `maxLineLength` comes out in parts. It has no I/O.
  - `DEFAULT_MAX_LINE_LENGTH` is the default `maxLineLength`: 1 MiB.
  - The `input` of `streamCommand` can be a `Readable`. The helper pipes it to stdin, and the end of the stream ends stdin. The helper does not end or destroy the stream.
  - `streamCommand` uses the splitter. At the end of the output, a last `\r` with no `\n` after it is no longer part of the line.
  - A fix of `streamCommand`: a line whose length is a multiple of `maxLineLength` no longer gives an empty line after its parts.
  
  This is a PATCH: new exports, a wider option type and a fix before 1.0.0, and no change to the other exports.
- @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11

## 0.68.10

### Patch Changes

- c2899fe: `@procedures/shell/command` gets `execProgramSync` and `execProgram`. Each starts a program, waits for its end and gives its output, as `execFileSync` and the promise form of `execFile` of Node do, and throws (or rejects) when the program fails. They start the program with `spawnProgramSync` and `spawnProgram`: on Windows they find a program only in the folders of `PATH`, and they start no shell. `programError` gives the error of a start result, and `EXEC_MAX_BUFFER` is the default limit of each output stream (1 MiB).
- @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

- d472a8b: A time limit, an abort and a stop end a command also when a descendant keeps the output pipes of the command.
  
  - Before, a command ended only when each holder of its stdout and stderr pipes closed them. A descendant that outlived the first process held `runCommand`, `streamCommand` and `ProcessRegistry.stop` after the time limit or the abort.
  - At a time limit, an abort or a stop, the pipes get 250 ms after the end of the first process. Then the command closes the pipes and ends.
  - On POSIX, `killTree` also signals the process group of a first process that ended, while a process of that group lives.
  - `ProcessRegistry.stop` gives `stopped: false` when the process did not end in the grace time. The documented rule of `stopped` is "true when this call ended a running process", so this change is a fix.
  - Without a time limit or a signal, a command ends when its pipes close, as in `node:child_process`.
- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1

## 0.60.0

### Patch Changes

- 7250ac5: Only the shell package starts a program. On Windows, each start finds a program name with no folder only in the folders of `PATH`, not in the working folder.
  
  - `@procedures/shell/command` has two new helpers. `spawnProgram(command, args, options)` starts a program that the caller keeps, for example a detached process. `spawnProgramSync(command, args, options)` starts a program and waits for its end. They take the options of `spawn` and `spawnSync` of Node, without `shell`: the option `shell` is always `false`. The default of `windowsHide` is `true`. The error of a failed start names the command.
  - `@procedures/server`: the background `mark --server` starts with `spawnProgram`. Before, on Windows, a start of `mark` by its name looked first in the working folder of the call.
  - `@procedures/claude-cli`: `startTurn()` starts `claude` with `spawnProgram`. Before, on Windows, a start of a name with no folder (from the option `executable` or from the environment variable) looked first in the working folder.
  - `@procedures/node`: the fresh bundle starts its build with `spawnProgramSync`. It starts `process.execPath`, so its behavior does not change.
  - A Windows caller that put a program in the working folder, and not in a folder of `PATH`, gets ENOENT after this change. Such a caller gives the path of the program, for example `.\mark.exe`.
- Updated dependencies [3075d86]
  - @procedures/client@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

### Patch Changes

- 2918e97: Two security fixes:
  
  - `@procedures/shell`: on Windows, a program name with no folder starts only from a folder of `PATH`, never from the working folder of the call. Before, a call such as "run `git` in this cloned repository" started a `git.exe` from the top folder of the repository. When no folder of `PATH` has the program, the start fails with `ENOENT`, as for a missing program, and the error names the program as before. `taskkill` starts by its full path in the system folder, and `shell.which` gives a match from `PATH` only.
  - `@procedures/fs`: under a root, a link to a missing target is resolved against the real folder of the link. Before, the check resolved a relative target against the text of the path. When an earlier part of the path was a link to a folder, the check said "inside the root" for a write that went outside it. A `..` in a relative target follows the rule of the system: POSIX goes up from the real folder of the name before it, and Windows removes that name as text. The archive procedures and the other users of `@procedures/fs/root` get the same fix.
- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1

## 0.47.0

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1

## 0.35.0

### Patch Changes

- 0b0cb42: One CLI-tool runner in `@procedures/shell` (dedupe review F2, tracker item O60).
  
  PATCH: new exports `defineCliTool` and `./testing`, no break. Before 1.0.0, a feature raises the PATCH, and the fixed group shares one version.
  
  - The new entry `@procedures/shell/cli` gives `defineCliTool({ name, resolve, error })`. Its runner has `run`, `runJson`, `output`, `json`, `arg` and `shellInput`. Each command goes as argv to `shell.run` through `ctx.client`, never as a shell string.
  - The entry also gives `cliArg()`, `buildArgv()`, `parseJsonDocument()`, `parseJsonOutput()`, the shared result `CliToolOutput` with `cliToolOutputSchema()`, and the program lookup `nodeScript()`, `execPathProgram()` and `findInPath()`. The package root exports them too.
  - The new entry `@procedures/shell/testing` gives `fakeShell(results)`: the shell procedures with their real schemas, effects and root rules, and handlers that record each input. Use `shell.module` in `createRegistry()`, or `shell.client` as `ctx.client`.
  - gh, npm, pnpm, docker and `cli.run` run their program through `defineCliTool()`. Each procedure keeps its path, its schemas, its effects and its behavior. The exported helpers (`resolveNpm`, `resolvePnpm`, the output types and schemas) stay.
  - `PnpmCommandOutput`, `NpmCommandOutput`, `DockerCommandOutput` and `CliRunOutput` extend `CliToolOutput`. Their schemas come from `cliToolOutputSchema()`. The `stderr` description of pnpm and `cli.run` now also names the error message when the program did not start.
  - `@procedures/restic` and `@procedures/tailscale` re-export `buildArgv`, `parseJsonOutput`, `FLAG_NAME` and `ArgValue` from `@procedures/shell/cli`. The two copies of `argv.ts` are gone.
  - `@procedures/vite` and `@procedures/vitest` use `cliArg()` for their argument guard.
  - `SERVER-LAYERS.md` records the one run path of a CLI wrapper, and the reasons.
- @procedures/client@0.35.0

## 0.34.0

### Patch Changes

- fa1a61a: Less boilerplate in each procedure definition (dedupe review F1, tracker item O58).
  
  PATCH (pre-1.0): this change adds exports and deprecates names. It removes no export and changes no behavior.
  
  - `@procedures/client` has the new export `typed<T>()`. It is the one pass-through schema that gives only the type `T`.
  - `@procedures/client` has the new export `definePackage(name, procedures, requires?)`. It gives `{ module, register }` and registers nothing at the call. The new type `PackageDefinition` is its result.
  - `zodAdapter` is deprecated. `input()` and `output()` take each Standard Schema and infer its type, so a zod schema goes in directly.
  - `typedAnySchema` and `outputSchema` are deprecated. Use `typed<T>()`. They give the same pass-through schema.
  - The procedures of the packages give their zod schemas to `input()` and `output()` directly. The `.build() as AnyProcedure` casts are gone. The schemas, the types of the exports and the validation do not change.
  - `mark procedure new` writes `.input(<Name>InputSchema)` and `.output(<Name>OutputSchema)`, without `zodAdapter`.
  
  Migration:
  
  - Apps: no change at this time. The deprecated names work until the next MINOR.
  - Before the next MINOR, replace `zodAdapter<T>(schema)` with `schema`. To keep the check of a schema against a type, write `const schema: z.ZodType<T> = ...`.
  - Before the next MINOR, replace `typedAnySchema<T>()` and `outputSchema<T>()` with `typed<T>()`.
  - A parse-only object (`{ parse }`) in `zodAdapter` becomes a Standard Schema with a `~standard` property.
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0

## 0.27.8

### Patch Changes

- 1834a5e: Fixes for the correctness findings of the second audit pass (roadmap O56).
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - `server.call` of `@procedures/peer` with `address` closes the connection that it makes for the call: after a success, an error and an abort. Before, each call left its client, its entry in the map of the connections and, with WebSocket, an open socket.
  - `parseIcs()` of `@procedures/ics` ignores the properties of a component inside an event. Before, the UID and the SUMMARY of a VALARM (Apple and iCloud give each alarm a UID) replaced those of the event.
  - EXDATE and RECURRENCE-ID of an event with a TZID now name an occurrence by its date in that zone. Before, the occurrences were compared by their date in UTC, so an evening event in a zone west of UTC kept its excluded occurrence and showed its override next to the original. `exdates` and `recurrenceId` hold dates in the zone of `tzid`: a value in UTC or in another zone changes to it.
  - `select()` of `@procedures/collections` withdraws the receives of the cases that lose, and `merge()` keeps no receive on an input while it waits for its reader. Before, each case that lost took the next value of its channel and dropped it, and `merge()` dropped about half of the values. `select()` now also gives a value that is `undefined` (a `Channel<void>`). New: `AsyncQueue.waitTake()`, `Channel.waitReceive()` and the optional `wait` of a `SelectCase`. `merge()` takes the inputs in turn.
  - `shell.run` of `@procedures/shell` refuses an encoding that `Buffer` does not know at the validation of its input. `runCommand()` gives a failure result and `streamCommand()` throws, before they start the program. Before, the decode threw in the listener of the child, which ended the host, and the call never settled. Each encoding that worked before still works.
  - `getTree()` of `ProcedureRegistry` in `@procedures/client` no longer writes into the stored procedures. When a path is a procedure and also the namespace of longer paths, its node is a namespace, and the procedure is at the key `""` of that node. Before, a longer path wrote its segment into the stored procedure of the shorter path (a segment such as `handler` replaced its handler), or replaced the namespace.
  
  Notice of the next MINOR: it makes the ReDoS guard of `$regex` in the collection queries of `@procedures/client` stricter. The guard will refuse a pattern with a variable or overlapping repeated group, for example `(a|a)*` or `(\w+\s){2}`. Write such a pattern without the repeated group, for example `\w+\s\w+\s`. Only a host that turns `$regex` on sees the change.
- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0

## 0.14.1

### Patch Changes

- 50d5453: A signal kills the process trees of `@procedures/shell` only when no other handler owns the signal. A host under `run()` of `@mark1russell7/service`, and the interrupt of `mark`, own their signals. Their stop aborts each call, and the abort of a procedure kills its tree, so a stream of `shell.stream` ends in band. Before, the first SIGTERM killed each tree before the drain, and the stream ended with `done`. The CI job `lifecycle` (CI-2) found it. The exit hook still kills each tree that runs at the exit of the process.
  
  PATCH: a bug fix. A process without another handler of the signal keeps the old behavior.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1

## 0.8.0

### Patch Changes

- 90ea741: The procedures declare their rules under a root of the files in `metadata.fsRoot` (roadmap R33). Without a root, nothing changes. Under the root of a host (`confineToRoot()` of `@procedures/fs`):
  
  - `sqlite.*` and `logs.*` are confined: `dbPath` must be in the root, and a call must give it. `:memory:` is not a path.
  - `lib.scan`, `lib.graph`, `lib.audit`, `lib.rename` and `procedure.new` are confined: their folder must be in the root, and without it the folder is the root.
  - Most `docker.*` procedures run docker in a working folder of the root. `docker.run`, `docker.exec`, `docker.build` and `docker.compose.*` are refused.
  - `git.*`, `pnpm.*`, `lib.new`, `shell.exec` and `shell.which` are refused.
  - `shell.run` and `shell.stream` run only as the nested call of a confined procedure that names them in `metadata.calls`.
  - The help of the global flag `--fs-root` (`@procedures/lib/cli-flags`) tells the new rule.
- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0

## 0.4.0

### Minor Changes

- 4c51727: The process registry of `@procedures/shell/command` gives the output of a process after a time. `processes.subscribe(id, { output, end })` calls `output` with each new piece of output and its stream, and `end` with the record at the end of the process. `processes.follow(id, { backlog, signal, maxBufferedBytes })` gives the output as an async stream: the kept output without a gap, the new pieces in UTF-8, a `dropped` item for a slow reader, and an `end` item. The end of the process removes each subscriber, and a follow that ends removes its subscriber.
  
  `node.logs` has the option `follow` (short `-f`). With it, the result is a stream: the kept output as `output` lines (`lines` limits them), each new line of stdout and stderr, and an `exit` item at the end of the process. The stream ends at the end of the process, at an abort of the caller and when the reader stops. `node.logs` declares `stream: { unbounded: true }`.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0

## 0.3.0

### Patch Changes

- c5528e4: Streams that can run without an end (roadmap R15). A procedure declares `stream: { unbounded: true }` in its metadata (`docker.logs`, for `follow`, and `shell.stream` do). `ProcedureServer` marks its stream response, and the faces that collect a stream obey the mark: HTTP without NDJSON answers 406 `NOT_ACCEPTABLE` at once (before, the request waited until a timeout), and the MCP transport stops the stream at its `streamLimits` (default 100 items or 30 seconds) and says so in the result (before, `docker.logs` with `follow` ended only at the time limit of 10 minutes).
- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1

## 0.2.0

### Minor Changes

- 76d0d64: **Breaking:** an import of a package registers nothing. The `./register` entry of a package registers its procedures, and the procedures of the modules that they need, in the global registry (ARCHITECTURE-PROPOSALS-2026-10, P9).
  
  - `import "@procedures/git"` gives the exports and registers nothing. Use `import "@procedures/git/register"`, or give `gitModule` (`@procedures/git/module`) to `createRegistry()`.
  - `import "@procedures/client/register"` registers the control flow (`client.chain` and the others) and `procedure.define`/`get`/`list`/`delete`. `createRegistry()` adds them to each new registry, as before. The new `registerClientProcedures(registry?)` does the same for any registry.
  - Each `register<Name>Procedures(registry?)` function is in the module of its package, takes a registry (the global one by default) and registers the modules that the package requires. `registerBridge` (splay) and `register` (store) are now `registerSplayProcedures` and `registerStoreProcedures`. The old names stay for one version.
  - `sideEffects` names only `./dist/register.js`, so a bundler can drop the rest of a package.
  - The bundles require `clientModule`, so `@procedures/bundle-mcp/register` gives the whole tool surface.
  - `lib new` makes `src/module.ts` and a root without side effects, and `procedure new` adds procedures to the module.

### Patch Changes

- Updated dependencies [0cf4bea]
- Updated dependencies [44d3e30]
- Updated dependencies [76d0d64]
  - @procedures/client@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
