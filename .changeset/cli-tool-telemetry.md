---
"@procedures/shell": patch
"@procedures/pnpm": patch
---

Each command of a CLI tool of `defineCliTool()` gives telemetry with an SDK of OpenTelemetry. It gives a span of kind `CLIENT` with the process attributes. It gives a point of the histogram `procedure.cli.duration`. A failure also gives a log record with the trace context. The nested `shell.run` call runs in the span. No span, point or record holds an argument, the environment, the working folder, the output or the text of an error. The new options `operation`, `answerExitCode` and `attributes` of `defineCliTool()` are optional. The new exports `CLI_TOOL_SCOPE`, `CLI_TOOL_ATTRIBUTES`, `CLI_TOOL_DURATION`, `CLI_TOOL_DURATION_BUCKETS`, `CLI_TOOL_FAILURE_EVENT` and `cliToolErrorType` name the telemetry. The pnpm commands give the pnpm command as the operation, and the attribute `procedure.pnpm.lease`. Exit code 1 of `pnpm.outdated` is an answer, not a failure. The new exports `PNPM_LEASE_ATTRIBUTE`, `PNPM_OPERATIONS` and `pnpmOperation` name them. `@procedures/shell` needs `@opentelemetry/api` 1.10 or later, for the logs API. A patch, as the rule for 0.x gives for a new feature.
