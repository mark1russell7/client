---
"@procedures/cli-kit": patch
---

A program of `createProcedureCli()` shows the cause of an error, has a root span and stops on Ctrl+C.

- The text of an error has its code and each cause. A second line has the flag `retryable` and the trace id, when there is one. Before, the text had only the message. `errorText()` is a new export.
- The new function `runMain(cli)` starts the command line of the process. `SIGINT` and `SIGTERM` abort the command, and the exit code is then 130 or 143. A second signal ends the process.
- `runMain()` has the option `close`, for example for a flush of the telemetry, with a time limit.
- A run of `runMain()` has one root span, one point of the histogram `cli.run.duration`, and a log record when it fails. `cli.run()` gives them with the new option `telemetry: true`.

PATCH: new exports and options, before 1.0.0. A script that compares the full text of an error gets more text for an error with a code or a cause.
