/**
 * `@procedures/cli-kit`: the home of command-line arguments, and a command line for any
 * procedure registry.
 *
 * An import of the package root registers nothing. `createProcedureCli()` makes a whole program.
 * The other exports are its parts: the parse, the help, the questions, the output and the command
 * line of an input (`commandLineOf()`, the inverse of the parse). The `mark` CLI uses the parts.
 * The `./module` entry gives the procedures `cli.parse`, `cli.help` and `cli.argv` as data.
 */

export {
  createProcedureCli,
  STANDARD_GLOBAL_FLAGS,
  type CliCallOptions,
  type CliClient,
  type CommandSource,
  type FormatContext,
  type FormatHook,
  type ProcedureCli,
  type ProcedureCliOptions,
  type ProcedureCliRunOptions,
} from "./cli.js";
export { DEFAULT_CLOSE_MS, DEFAULT_STOP_MS, runMain, type MainProcess, type RunMainOptions } from "./main.js";
export { StopSignalError, type StopSignal } from "./stop-signal.js";
export { errorText } from "./error-text.js";
export { CLI_KIT_SCOPE, CLI_RUN_ATTRIBUTES, CLI_RUN_DURATION, CLI_RUN_FAILED, FAILED_RESULT_TYPE, USAGE_ERROR_TYPE } from "./telemetry.js";
export {
  findChildren,
  findGlobalFlag,
  findProcedure,
  parseCommandLine,
  parseLeadingGlobals,
  PARSE_PROBLEM_CODES,
  procedureFlags,
  type GlobalFlag,
  type Globals,
  type ParsedCommandLine,
  type ParseOptions,
  type ParseProblem,
  type ParseProblemCode,
} from "./args.js";
export {
  convertValue,
  extractSchemaFields,
  fieldTypeOf,
  fieldsOf,
  mergeValue,
  resultFieldsOf,
  resultFieldsOfSchema,
  toCamel,
  toKebab,
  type CLIMeta,
  type CommandLike,
  type Converted,
  type FieldKind,
  type FieldType,
  type SchemaFieldInfo,
} from "./fields.js";
export {
  generateHelp,
  groupHelp,
  programHelp,
  rootHelp,
  validationMessage,
  type HelpOptions,
  type ProgramHelpOptions,
  type RootHelpOptions,
} from "./help.js";
export {
  askMissing,
  canAsk,
  missingFields,
  processTerminal,
  questionOf,
  terminalAsker,
  type Answer,
  type Asked,
  type Asker,
  type Terminal,
} from "./ask.js";
export { formatOutput, plainPrint, type OutputFormat, type Print, type Spinner } from "./format.js";
export { failureOf } from "./failure.js";
export { CommandLineError, commandLineOf, type CommandLineErrorCode, type CommandLineOptions } from "./argv.js";
export { CliParseProblemSchema } from "./types.js";
export type {
  CliArgvInput,
  CliArgvOutput,
  CliHelpInput,
  CliHelpOutput,
  CliParseInput,
  CliParseOutput,
  CliParseProblem,
  CommandDescription,
  CommandMetaInput,
  GlobalFlagInput,
} from "./types.js";
