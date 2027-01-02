/**
 * A command line for a procedure registry.
 *
 * `createProcedureCli()` makes a program from the procedures: the flags come from the input
 * schemas, and the help comes from the metadata. A missing argument is a question in a
 * terminal. A value `@<file>` is the text of the file. A format hook of a procedure writes its
 * human output.
 */

import { readFileSync } from "node:fs";
import {
  Client,
  LocalTransport,
  ProcedureRegistry,
  pathToKey,
  pathToMethod,
  type AnyProcedure,
  type Method,
} from "@procedures/client";
import { errorMessage } from "@mark1russell7/text";
import {
  findChildren,
  parseCommandLine,
  problemOf,
  type GlobalFlag,
  type Globals,
  type ParsedCommandLine,
  type ParseProblem,
  type ParseProblemCode,
} from "./args.js";
import { askMissing, canAsk, missingFields, processTerminal, terminalAsker, untilAbort, type Asker, type Terminal } from "./ask.js";
import { namesFile, readAtFile } from "./at-file.js";
import { failureOf } from "./failure.js";
import { fieldsOf, listedProblem, ownValue, resultFieldsOf, takesOtherFields, type CLIMeta, type CommandLike } from "./fields.js";
import { formatOutput, OUTPUT_FORMATS, plainPrint, type OutputFormat, type Print } from "./format.js";
import { generateHelp, groupHelp, programHelp, programTitle, typedName, validationMessage } from "./help.js";

/** The global flags of each program of `createProcedureCli()`. The option `globals` adds more. */
export const STANDARD_GLOBAL_FLAGS: readonly GlobalFlag[] = [
  { long: "help", short: "h", takesValue: false, description: "Show the help" },
  { long: "version", short: "v", takesValue: false, hidden: true, description: "Show the version" },
  { long: "format", short: "f", takesValue: true, description: "The output format: text, json, table or streaming" },
  { long: "json", takesValue: false, description: "Write the whole result as JSON, a stream as one line for each item" },
  { long: "data", takesValue: true, description: "The input as a JSON object, or @<file> for a file with the JSON object" },
  { long: "no-input", takesValue: false, description: "Never ask for a missing argument (also when CI is set)" },
];

/** The help text of `--data` in a program that reads no files. */
const DATA_WITHOUT_FILES = "The input as a JSON object";

/** How many times the program asks for one argument when the answers are wrong. */
const ASK_TRIES = 3;

/** The commands of a program: a list of procedures or descriptions, or a registry. */
export type CommandSource = readonly CommandLike[] | { getAll(): readonly CommandLike[] };

/** The options of a call of a `CliClient`. */
export interface CliCallOptions {
  /** The signal that aborts the call. */
  signal?: AbortSignal | undefined;
}

/**
 * The client that runs the commands, for example a `Client` of `@procedures/client` over HTTP.
 * The command line uses `stream()` when the client has it, and else `call()`.
 */
export interface CliClient {
  /** This function gives each item of the result of a procedure. */
  stream?(method: Method, payload: unknown, options?: CliCallOptions): AsyncIterable<unknown>;
  /** This function gives the result of a procedure. */
  call?(method: Method, payload: unknown, options?: CliCallOptions): Promise<unknown>;
  /** This function closes the client. The program calls it only for a client that it made for one run. */
  close?(): Promise<void> | void;
}

/** The data that a format hook gets. */
export interface FormatContext {
  /** The path of the command. */
  path: readonly string[];
  /** The input of the command. */
  input: unknown;
  /** The output format: `text` or `streaming`. */
  format: OutputFormat;
  /** The print functions of the program. */
  print: Print;
}

/**
 * A format hook writes the human output of one procedure. It gives a text or lines, and the
 * program prints them. Or it prints with `context.print` and gives nothing. The program uses a
 * hook only for the formats `text` and `streaming`. `--json` and `--format table` do not use it.
 */
export type FormatHook = (result: unknown, context: FormatContext) => string | readonly string[] | undefined | void;

/** The options of `createProcedureCli()`. */
export interface ProcedureCliOptions {
  /** The name of the program, as a person types it. */
  name: string;
  /** The version that `--version` shows. Without it, `--version` shows the help. */
  version?: string | undefined;
  /** The text after the name in the first line of the help. */
  description?: string | undefined;
  /**
   * The commands: procedures, descriptions of procedures, or a registry. A function gives them
   * when the program starts, for example from a lazy import.
   */
  procedures: CommandSource | (() => CommandSource | Promise<CommandSource>);
  /**
   * The path of the command that starts when the command line names no command, for example
   * `["plan"]`. In a program with only this command, no word names a command: each word is an
   * argument, and `--help` shows the help of the command.
   */
  defaultCommand?: readonly string[] | undefined;
  /**
   * The exit code of a wrong command line: an unknown command or flag, or an invalid input. Many
   * programs use 2, so a script can find a wrong call. The default is 1. An error of the command
   * and a failed result always give 1.
   */
  usageExitCode?: number | undefined;
  /**
   * The client that runs the commands. A function makes the client from the global flags, for
   * example from `--port`. Without a client, the commands run in this process on the procedures.
   *
   * The function makes one client for each run. The program closes that client after the call, with
   * `Symbol.asyncDispose` or `close()`, so an open connection does not keep the process alive. The
   * program does not close a client that the option gives as a value: the caller owns it.
   */
  client?: CliClient | ((globals: Globals) => CliClient | Promise<CliClient>) | undefined;
  /**
   * More global flags. A flag with the long name of a standard flag replaces its letter and its
   * help text. The program still reads it as the standard flag: `--format` always names the output
   * format. A flag that uses the letter of a standard flag takes that letter.
   */
  globals?: readonly GlobalFlag[] | undefined;
  /** The format hooks, by the path of the procedure with dots, for example `"job.status"`. */
  format?: Readonly<Record<string, FormatHook>> | undefined;
  /** The print functions. The default writes plain text to the console. */
  print?: Print | undefined;
  /** The lines of the help after the list of the commands. */
  footer?: readonly string[] | undefined;
  /** The terminal state that decides if the program asks. Tests give a fake. */
  terminal?: Terminal | undefined;
  /** The function that asks one question. Tests give a fake. */
  ask?: Asker | undefined;
  /**
   * The function that reads a file for a value `@<file>`. The default reads the file as UTF-8.
   * `false` turns `@<file>` off: a value that starts with `@` stays text.
   */
  readFile?: ((path: string) => string) | false | undefined;
  /**
   * The function that gets the problems of a wrong command line as records, before the program
   * prints their texts. These are the problems of the parse, an unknown command, a wrong `--format`
   * or `--data`, and an invalid input. A program can log them or write them as JSON. The run then ends
   * with `usageExitCode`.
   */
  onProblems?: ((problems: readonly ParseProblem[], path: readonly string[]) => void) | undefined;
}

/** The options of one run. */
export interface ProcedureCliRunOptions {
  /** The signal that aborts the run: the call of the command, a question and each other wait. */
  signal?: AbortSignal | undefined;
}

/** A program of `createProcedureCli()`. */
export interface ProcedureCli {
  /** The name of the program. */
  readonly name: string;
  /** The global flags of the program. */
  readonly globals: readonly GlobalFlag[];
  /**
   * This function starts one command line (without the program name) and gives the exit code.
   * The exit code is 1 for an unknown command, an invalid input, an error or a failed result.
   * `usageExitCode` changes it for an unknown command and an invalid input. Else it is 0.
   */
  run(argv: readonly string[], options?: ProcedureCliRunOptions): Promise<number>;
}

/**
 * This function gives the global flags: the standard flags, then the flags of the options. A
 * standard flag loses its letter when a flag of the options uses that letter. `readsFiles` is false
 * for a program that reads no file: the help of `--data` then names no file.
 */
export function mergeGlobals(extra: readonly GlobalFlag[], readsFiles = true): GlobalFlag[] {
  const names = new Set(extra.map((flag) => flag.long));
  const letters = new Set(extra.map((flag) => flag.short));
  const standard = STANDARD_GLOBAL_FLAGS.filter((flag) => !names.has(flag.long)).map((flag) => ({
    ...flag,
    ...(flag.short !== undefined && letters.has(flag.short) ? { short: undefined } : {}),
    ...(flag.long === "data" && !readsFiles ? { description: DATA_WITHOUT_FILES } : {}),
  }));
  return [...standard, ...extra];
}

/** This function gives the list of a command source. */
function commandsOf(source: CommandSource): readonly CommandLike[] {
  return "getAll" in source ? source.getAll() : source;
}

/** This function makes a client in this process over the procedures of a source. */
function localClient(source: CommandSource): CliClient {
  let registry: ProcedureRegistry;
  if (source instanceof ProcedureRegistry) {
    registry = source;
  } else {
    registry = new ProcedureRegistry();
    for (const procedure of commandsOf(source)) registry.register(procedure as AnyProcedure);
  }
  const client = new Client({ transport: new LocalTransport({ registry }) }).useRegistry(registry);
  return {
    stream: (method, payload, options) => client.stream(method, payload, options?.signal ? { signal: options.signal } : {}),
  };
}

/** This function gives each item of the result of a call. */
async function* itemsOf(client: CliClient, method: Method, payload: unknown, options: CliCallOptions): AsyncIterable<unknown> {
  if (client.stream) {
    yield* client.stream(method, payload, options);
    return;
  }
  if (client.call) {
    yield await client.call(method, payload, options);
    return;
  }
  throw new Error("The client has no stream() and no call()");
}

/** This function closes a client, when it has a function for that. */
async function closeClient(client: CliClient): Promise<void> {
  const dispose = (client as { [Symbol.asyncDispose]?: () => PromiseLike<void> })[Symbol.asyncDispose];
  if (typeof dispose === "function") await dispose.call(client);
  else await client.close?.();
}

/** This function tells if an error is the refusal of the input by a client. */
function refusesInput(error: unknown): boolean {
  return (error as { code?: unknown } | null | undefined)?.code === "VALIDATION_ERROR";
}

/** The parts of a program that are the same for each run. */
interface ProgramSetup {
  options: ProcedureCliOptions;
  globalFlags: readonly GlobalFlag[];
  readFile: ((path: string) => string) | undefined;
  usageExitCode: number;
}

/** The command that a run starts: the command, its metadata and its name in the messages. */
interface Target {
  path: readonly string[];
  procedure: CommandLike;
  meta: CLIMeta;
  globals: Globals;
  format: OutputFormat;
  /** The command as a person types it */
  command: string;
  /** The command in the hint of the help */
  helpCommand: string;
}

/** The end of a run before its last step: the exit code is in the run. */
class RunEnd extends Error {}

/**
 * One run of a program. Each step is a method: find the command, read `--data`, ask, validate,
 * make the client, call. A step that ends the run throws a `RunEnd`.
 */
class ProgramRun {
  code = 0;
  readonly #setup: ProgramSetup;
  readonly #print: Print;
  readonly #signal: AbortSignal | undefined;
  /** The texts that are out as errors, so the last line does not say them again */
  readonly #errors = new Set<string>();

  constructor(setup: ProgramSetup, runOptions: ProcedureCliRunOptions) {
    this.#setup = setup;
    this.#signal = runOptions.signal;
    const print = setup.options.print ?? plainPrint();
    this.#print = {
      info: (message) => print.info(message),
      error: (message) => {
        this.#errors.add(message);
        print.error(message);
      },
      success: (message) => print.success(message),
      warning: (message) => print.warning(message),
      table: (data, options) => print.table(data, options),
      spin: (message) => print.spin(message),
    };
  }

  async run(argv: readonly string[]): Promise<number> {
    try {
      const { options } = this.#setup;
      const source = await untilAbort(typeof options.procedures === "function" ? options.procedures() : options.procedures, this.#signal);
      const target = this.#resolve(argv, commandsOf(source));
      let input = this.#withData(target.parsed.input, target);
      input = await this.#ask(input, target);
      const validated = await this.#validate(input, target);
      await this.#call(source, validated, target);
    } catch (error) {
      if (!(error instanceof RunEnd)) this.#fail(`Error: ${errorMessage(error)}`);
    }
    return this.code;
  }

  #fail(message: string, exitCode = 1): void {
    this.#print.error(message);
    this.code = exitCode;
  }

  #end(code: number): never {
    this.code = code;
    throw new RunEnd();
  }

  /** A wrong command line: the problems go to `onProblems`, then the texts and the hint to stderr. */
  #failUsage(problems: readonly ParseProblem[], path: readonly string[], texts: readonly string[], hint?: string): never {
    this.#setup.options.onProblems?.(problems, path);
    for (const text of texts) this.#print.error(text);
    if (hint) this.#print.warning(hint);
    this.#end(this.#setup.usageExitCode);
  }

  /** A wrong command line with one problem. */
  #failOne(code: ParseProblemCode, path: readonly string[], message: string, flag?: string, hint?: string): never {
    this.#failUsage([problemOf(code, message, flag, flag?.slice(2))], path, [message], hint);
  }

  /** An input that the schema or the client refuses. */
  #failInput(text: string, { command, helpCommand, path }: Target, hint = true): never {
    const message = `Invalid input for ${command}:\n  ${text}`;
    this.#failOne("INVALID_INPUT", path, message, undefined, hint ? `Run '${helpCommand} --help' for the options.` : undefined);
  }

  /** Find the command. The help, the version and a wrong command line end the run here. */
  #resolve(argv: readonly string[], commands: readonly CommandLike[]): Target & { parsed: ParsedCommandLine } {
    const { options, globalFlags, readFile } = this.#setup;
    const { name, defaultCommand, version } = options;
    const parsed = parseCommandLine(argv, commands, { name, globals: globalFlags, readFile, defaultCommand });
    const { path, procedure, globals, defaulted } = parsed;
    // The command as a person types it: the default command has no command word
    const command = defaulted || path.length === 0 ? name : `${name} ${path.join(" ")}`;
    // The help with the flags of the command. In a program with more commands, the plain --help lists the commands.
    const helpCommand = defaulted && commands.length > 1 ? `${name} ${path.join(" ")}` : command;

    // An unknown command is the first problem to report
    if (path.length > 0 && !procedure) {
      const isGroup = findChildren(commands, path).length > 0;
      if (!isGroup || parsed.extraArguments.length > 0) {
        const words = [...path, ...parsed.extraArguments.slice(0, 1)];
        this.#failOne("UNKNOWN_COMMAND", path, `Unknown command: ${name} ${words.join(" ")}`, undefined, `Run '${name} --help' for available commands.`);
      }
    }
    if (parsed.errors.length > 0) {
      this.#failUsage(parsed.problems, path, parsed.errors, `Run '${helpCommand} --help' for the options.`);
    }

    if (globals["version"] === true && version !== undefined) {
      this.#print.info(`${name} v${version}`);
      this.#end(0);
    }
    // A program without a version has only its help to show
    const help = globals["help"] === true || globals["version"] === true;

    const formatOverride = globals["json"] === true ? "json" : globals["format"] === undefined ? undefined : String(globals["format"]);
    if (formatOverride !== undefined && !OUTPUT_FORMATS.includes(formatOverride as OutputFormat)) {
      this.#failOne("BAD_FORMAT", path, `Invalid format: ${formatOverride}. Valid formats: ${OUTPUT_FORMATS.join(", ")}`, "--format");
    }

    // The help of the program, of a group or of a command
    if (path.length === 0 || (defaulted && help)) {
      const lines = programHelp(commands, { name, title: programTitle(options), footer: options.footer, globals: globalFlags, defaultCommand });
      for (const line of lines) this.#print.info(line);
      this.#end(0);
    }
    if (!procedure) {
      for (const line of groupHelp(name, commands, path) ?? []) this.#print.info(line);
      this.#end(0);
    }
    const meta = (procedure.metadata ?? {}) as CLIMeta;
    if (help) {
      this.#print.info(generateHelp(path, meta, fieldsOf(procedure), resultFieldsOf(procedure), { name, globals: globalFlags }));
      this.#end(0);
    }
    return { parsed, path, procedure, meta, globals, format: (formatOverride ?? meta.output ?? "text") as OutputFormat, command, helpCommand };
  }

  /** The input with `--data`: one JSON object. The flags and the arguments go over its fields. */
  #withData(input: Record<string, unknown>, { globals, path, procedure }: Target): Record<string, unknown> {
    if (globals["data"] === undefined) return input;
    const given = String(globals["data"]);
    const { readFile } = this.#setup;
    const wrong = (message: string): never => this.#failOne("BAD_DATA", path, message, "--data");
    if (!readFile && namesFile(given)) wrong(`--data ${given}: this program reads no files`);
    const read = readAtFile(given, "--data", readFile ?? ((file) => file));
    if (!read.ok) return wrong(read.error);
    let data: unknown;
    try {
      data = JSON.parse(read.text);
    } catch (error) {
      return wrong(`--data needs a JSON object: ${errorMessage(error)}`);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return wrong("--data needs a JSON object");
    this.#warnUnknownKeys(data, procedure);
    return { ...(data as Record<string, unknown>), ...input };
  }

  /** A key of `--data` that the schema drops is often a wrong name, so the program says it. */
  #warnUnknownKeys(data: object, procedure: CommandLike): void {
    if (procedure.input === undefined || takesOtherFields(procedure.input)) return;
    const names = new Set(fieldsOf(procedure).map((field) => field.name));
    for (const key of Object.keys(data)) {
      if (!names.has(key)) this.#print.warning(`--data: the command has no field "${key}"`);
    }
  }

  /** In a terminal, the program asks for each necessary argument that is missing. */
  async #ask(input: Record<string, unknown>, target: Target): Promise<Record<string, unknown>> {
    const { options } = this.#setup;
    const missing = missingFields(fieldsOf(target.procedure), input);
    if (missing.length === 0 || !canAsk(target.globals["no-input"] === true, target.meta, options.terminal ?? processTerminal())) return input;
    const asked = await askMissing(missing, input, options.ask ?? terminalAsker, {
      tries: ASK_TRIES,
      signal: this.#signal,
      onWrong: (error) => this.#print.error(error),
    });
    if (asked.ok) return asked.input;
    if (!asked.cancelled) this.#failInput(asked.error, target, false);
    this.#fail("Cancelled");
    return this.#end(1);
  }

  /**
   * A procedure with a schema validates the input here. A description without a schema leaves the
   * validation to the client. This step finds only a missing field and a value that is not in a list.
   */
  async #validate(input: Record<string, unknown>, target: Target): Promise<unknown> {
    const { procedure } = target;
    const schema = procedure.input as { parse?: (data: unknown) => unknown; parseAsync?: (data: unknown) => Promise<unknown> } | undefined;
    if (typeof schema?.parse === "function") {
      try {
        // A schema with an async refinement has only the async parse
        return await untilAbort(typeof schema.parseAsync === "function" ? schema.parseAsync(input) : schema.parse(input), this.#signal);
      } catch (error) {
        if (this.#signal?.aborted) throw error;
        this.#failInput(validationMessage(error, procedure), target);
      }
    }
    const fields = fieldsOf(procedure);
    const problems = missingFields(fields, input).map((field) => `${typedName(procedure, field.name)}: Required`);
    for (const field of fields) {
      const value = ownValue(input, field.name);
      const problem = value === undefined || value === null ? undefined : listedProblem(value, field.fieldType, typedName(procedure, field.name));
      if (problem !== undefined) problems.push(problem);
    }
    if (problems.length > 0) this.#failInput(problems.join("\n  "), target);
    return input;
  }

  /** Call the command. A client of the `client` function is of this run, so the run closes it. */
  async #call(source: CommandSource, input: unknown, target: Target): Promise<void> {
    const { client: option } = this.#setup.options;
    const made = typeof option === "function";
    const client = option === undefined ? localClient(source) : made ? await this.#made(option(target.globals)) : option;
    try {
      await this.#printItems(client, input, target);
    } catch (error) {
      const checkedHere = typeof (target.procedure.input as { parse?: unknown } | undefined)?.parse === "function";
      // After a check here, the same code comes from a call inside the command
      if (!checkedHere && refusesInput(error)) this.#failInput(errorMessage(error), target);
      throw error;
    } finally {
      if (made) await this.#close(client);
    }
  }

  /** This method waits for the client of the `client` function. A client that comes after the stop of the program is closed too. */
  async #made(wait: CliClient | Promise<CliClient>): Promise<CliClient> {
    try {
      return await untilAbort(wait, this.#signal);
    } catch (error) {
      if (this.#signal?.aborted) void Promise.resolve(wait).then((late) => this.#close(late), () => undefined);
      throw error;
    }
  }

  async #close(client: CliClient): Promise<void> {
    try {
      await closeClient(client);
    } catch (error) {
      this.#print.warning(`The client did not close: ${errorMessage(error)}`);
    }
  }

  /** Print each item when it arrives. A failed item makes the command fail. */
  async #printItems(client: CliClient, input: unknown, target: Target): Promise<void> {
    const { path, format, meta, procedure, command } = target;
    const print = this.#print;
    const hook = format === "text" || format === "streaming" ? ownValue(this.#setup.options.format, pathToKey(path)) : undefined;
    // A stream gives more than one JSON value: one line for each makes the output NDJSON
    const compact = procedure.streaming === true || meta.output === "streaming";
    let failure: string | undefined;
    const printItem = (item: unknown): void => {
      const text = hook ? hook(item, { path, input, format, print }) : undefined;
      if (typeof text === "string") {
        print.info(text);
      } else if (Array.isArray(text)) {
        for (const line of text as readonly string[]) print.info(line);
      } else if (!hook) {
        formatOutput(print, item, format, { compact });
      }
      failure ??= failureOf(item);
    };

    const name = path.join(" ");
    const spinner = format === "streaming" ? print.spin(`Running ${name}...`) : undefined;
    try {
      let items = 0;
      for await (const item of itemsOf(client, pathToMethod([...path]), input, { signal: this.#signal })) {
        if (spinner && items === 0) spinner.stop();
        items++;
        printItem(item);
      }
      if (spinner) {
        if (failure === undefined) spinner.succeed(`${name} complete`);
        else spinner.fail(`${name} failed`);
      }
    } catch (error) {
      spinner?.stop();
      throw error;
    }
    if (failure !== undefined) {
      this.#fail(this.#errors.has(failure) ? `${command} failed` : `${command} failed: ${failure}`);
    }
  }
}

/**
 * This function makes a command line for a procedure registry. The program gives help, `--json`,
 * questions for missing arguments, `@<file>` input and short flags from `meta.shorts`.
 *
 * @example
 * ```ts
 * const cli = createProcedureCli({ name: "tool", version: "1.0.0", procedures: registry });
 * process.exitCode = await cli.run(process.argv.slice(2));
 * ```
 */
export function createProcedureCli(options: ProcedureCliOptions): ProcedureCli {
  const readFile = options.readFile === false ? undefined : (options.readFile ?? ((path: string) => readFileSync(path, "utf8")));
  const globalFlags = mergeGlobals(options.globals ?? [], readFile !== undefined);
  const setup: ProgramSetup = { options, globalFlags, readFile, usageExitCode: options.usageExitCode ?? 1 };
  return {
    name: options.name,
    globals: globalFlags,
    run: (argv, runOptions = {}) => new ProgramRun(setup, runOptions).run(argv),
  };
}
