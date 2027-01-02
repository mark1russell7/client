/**
 * `@procedures/shell/cli`: the shared parts of the CLI wrapper packages (dedupe review F2).
 *
 * - `defineCliTool()` gives the runner of a program: `run`, `runJson`, `output`, `json` and the
 *   argument guard. Each command goes as argv to the `shell.run` procedure, never as a shell string.
 * - `cliArg()`, `buildArgv()`, `parseJsonDocument()`, `parseJsonOutput()` and `parseNdjson()` build the argv and
 *   read the output.
 * - `CliToolOutput` and `cliToolOutputSchema()` are the shared result and its schema.
 * - `answerCode()` gives the exit code of a program that ended by itself, and `stopWords()` tells what stopped it (a time
 *   limit, an abort, a signal). `commandFailure()` makes the error of a failed command.
 * - `nodeScript()`, `execPathProgram()` and `findInPath()` find the program without a shell.
 * - `findProgram()`, `requireProgram()` and `programCandidates()` find the program of a local engine from its
 *   `ProgramSpec`. `ProgramMissingError` tells that the host does not have it.
 * - `CLI_TOOL_SCOPE`, `CLI_TOOL_ATTRIBUTES` and `CLI_TOOL_DURATION` name the telemetry of each
 *   command of a tool: its span, its point of the duration histogram and the log record of a failure.
 *
 * This entry point has no side effects: it registers no procedures.
 */

export { cliArg, buildArgv, parseJsonDocument, parseJsonOutput, parseNdjson, FLAG_NAME, type ArgValue, type NdjsonRead } from "./argv.js";
export {
  cliToolOutputFields,
  cliToolOutputSchema,
  cliToolJsonOutputSchema,
  type CliToolOutput,
  type CliToolJsonOutput,
  type CliToolOutputFields,
} from "./output.js";
export { answerCode, didNotStart, endWords, outcomeOf, stopWords, type CommandOutcome, type ProgramResult } from "../command/outcome.js";
export { commandOutcomeFields, programResultFields, type CommandOutcomeFields, type ProgramResultFields } from "../outcome-schema.js";
export { nodeScript, execPathProgram, findInPath, type CliProgram } from "./program.js";
export {
  findProgram,
  programCandidates,
  programFilesFolders,
  programNotFound,
  requireProgram,
  ProgramMissingError,
  HOMEBREW_FOLDERS,
  type FindProgramOptions,
  type OtherProgram,
  type ProgramEnv,
  type ProgramSpec,
} from "./search.js";
export {
  defineCliTool,
  CliToolError,
  commandFailure,
  type CliTool,
  type StreamingCliTool,
  type CliToolOptions,
  type CliToolContext,
  type CliRunOptions,
  type CliShellInput,
} from "./tool.js";
export {
  CLI_TOOL_ATTRIBUTES,
  CLI_TOOL_DURATION,
  CLI_TOOL_DURATION_BUCKETS,
  CLI_TOOL_FAILURE_EVENT,
  CLI_TOOL_SCOPE,
  cliToolErrorType,
  type CliToolAttributeValue,
} from "./telemetry.js";
