/**
 * The procedures of `@procedures/powershell`: a PowerShell script as one typed call, and two
 * fixed scripts with typed output.
 *
 * | Procedure | Script |
 * | --- | --- |
 * | `powershell.invoke` | the script of the caller, with its parameters as `$params` |
 * | `powershell.processes` | the processes of the CIM class `Win32_Process` (Windows) |
 * | `powershell.version` | the fields of `$PSVersionTable` |
 *
 * Each procedure starts PowerShell with a fixed argument list through a nested `shell.run` call,
 * the runner of `defineCliTool()`: `-NoProfile -NonInteractive -EncodedCommand <wrapper>`. The
 * script and its parameters go to the wrapper in environment variables (`script.ts`). So each run
 * has a span of kind CLIENT, for example `powershell invoke` or `pwsh version`. It also has a point
 * of the histogram `procedure.cli.duration`, and a failure has a log record in the trace. No span,
 * point or record has the script, a parameter or the output.
 *
 * The program comes from the host, not from the input: the `executables` option of
 * `createPowershellModule()`, then the search of `programs.ts`. The input can select the edition:
 * `desktop` (Windows PowerShell 5.1) or `core` (PowerShell 7).
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, commandFailure, defineCliTool, programNotFound, ProgramMissingError, stopWords, type CliTool, type FindProgramOptions } from "@procedures/shell/cli";
import * as z from "zod";
import { parseProcessRows, parseVersion, readRun, type PowershellMessage, type PowershellResult, type ProcessRow } from "./parse.js";
import { defaultEdition, findPowershell, POWERSHELL_PROGRAMS, requirePowershell, type PowershellEdition, type PowershellSearchOptions } from "./programs.js";
import { DEFAULT_DEPTH, MAX_DEPTH, MAX_VALUE_LENGTH, paramsJson, PROCESSES_SCRIPT, scriptEnv, VERSION_SCRIPT, WRAPPER_ARGS, type ScriptRun } from "./script.js";

/**
 * The settings of the host for the procedures of this package. The procedure input cannot change
 * them. The fields of `FindProgramOptions` (the environment, the operating system and the file
 * check) change the search for the program. Their defaults come from the host.
 */
export interface PowershellProceduresOptions extends FindProgramOptions {
  /** The edition of a call with no edition in its input (default: `desktop` on Windows, else `core`) */
  readonly edition?: PowershellEdition | undefined;
  /** The program of each edition. Without it, the search of `programs.ts` finds the program at each call. */
  readonly executables?: Readonly<Partial<Record<PowershellEdition, string>>> | undefined;
}

/** The operations of the runs: the name of each span and the attribute of each metric point */
export type PowershellOperation = "invoke" | "processes" | "version";

/** The name of the program of each edition in the telemetry */
const TOOL_NAMES: Readonly<Record<PowershellEdition, string>> = { desktop: "powershell", core: "pwsh" };

/** The reason that a root of the files cannot confine a PowerShell procedure */
const ROOT_REFUSAL = "a PowerShell script reads and changes the whole host, and a root of the files cannot confine it";

/** The time limit of each run, in milliseconds */
const timeout = z.number().int().positive().default(30_000).describe("The time limit, in milliseconds (default: 30000)");

/** The program comes from the host: an input that names one is refused */
const executable = z
  .never({ error: "powershell takes its program from the host: give executables to createPowershellModule()" })
  .optional();

const edition = z
  .enum(["desktop", "core"])
  .optional()
  .describe("The edition: desktop (Windows PowerShell 5.1) or core (PowerShell 7, pwsh). The default comes from the host.");

const InvokeInputSchema = z.object({
  script: z.string().min(1).max(MAX_VALUE_LENGTH).describe("The PowerShell script. It reads its parameters as $params. Each object of its pipeline is a value of the output."),
  params: z
    .record(z.string(), z.unknown())
    .refine((value) => {
      try {
        return paramsJson(value).length <= MAX_VALUE_LENGTH;
      } catch {
        return false;
      }
    }, `the parameters must be a JSON object of at most ${MAX_VALUE_LENGTH} characters`)
    .default({})
    .describe("The parameters of the script, as a JSON object. The script reads them as $params, for example $params.name."),
  depth: z.number().int().min(1).max(MAX_DEPTH).default(DEFAULT_DEPTH).describe(`The levels of objects in each value of the output (default: ${DEFAULT_DEPTH}). A deeper object becomes its text.`),
  edition,
  timeout,
  executable,
});
type InvokeInput = z.infer<typeof InvokeInputSchema>;

const ProcessesInputSchema = z.object({
  pid: z.number().int().min(0).max(4_294_967_295).optional().describe("A process id. Without it, the output has all the processes."),
  edition,
  timeout,
  executable,
});
type ProcessesInput = z.infer<typeof ProcessesInputSchema>;

const VersionInputSchema = z.object({ edition, timeout, executable });
type VersionInput = z.infer<typeof VersionInputSchema>;

const MessageSchema = z.object({ stream: z.enum(["warning", "verbose", "debug", "information", "error", "console", "stderr"]), text: z.string() });

/** The output of `powershell.invoke` */
export interface InvokeOutput {
  /** The objects of the pipeline of the script, as JSON values */
  values: unknown[];
  /** The messages of the warning, verbose, debug, information and error streams, the console and the standard error */
  messages: PowershellMessage[];
}
const InvokeOutputSchema = z.object({ values: z.array(z.unknown()), messages: z.array(MessageSchema) });

/** The output of `powershell.processes` */
export interface ProcessesOutput {
  /** One row for each process. A process id that does not exist gives no row. */
  processes: ProcessRow[];
}
const ProcessesOutputSchema = z.object({
  processes: z.array(
    z.object({
      pid: z.number(),
      ppid: z.number(),
      name: z.string(),
      path: z.string().optional(),
      commandLine: z.string().optional(),
      startTime: z.number().optional(),
      workingSet: z.number(),
    })
  ),
});

/** The output of `powershell.version` */
export interface VersionOutput {
  /** False when the host does not have the program of the edition */
  found: boolean;
  /** The version, for example `5.1.26100.1` or `7.5.4` */
  version?: string;
  /** The edition of the program, in lower case: `desktop` or `core` */
  edition?: string;
  /** The operating system. Only PowerShell 6 and later give it. */
  os?: string;
  /** The platform, for example `Win32NT` or `Unix`. Only PowerShell 6 and later give it. */
  platform?: string;
}
const VersionOutputSchema = z.object({
  found: z.boolean(),
  version: z.string().optional(),
  edition: z.string().optional(),
  os: z.string().optional(),
  platform: z.string().optional(),
});

/**
 * True when the output of `shell.run` tells that the program did not start. `shell.run` gives
 * exit code 1 and the error of the start as the standard error, for example `spawn pwsh EACCES`.
 */
function didNotStart(result: { exitCode: number; stdout: string; stderr: string }): boolean {
  return result.exitCode === 1 && result.stdout === "" && /^spawn .+ E[A-Z0-9]+$/.test(result.stderr.trim());
}

/** The metadata that each procedure of this package shares */
const COMMON_META = { output: "json", calls: ["shell.run"], fsRoot: { refuse: ROOT_REFUSAL } } as const;

/**
 * This function gives the procedures of this package with the settings of the host. The program
 * of each edition is the option, or the result of the search at each call.
 */
export function createPowershellProcedures(options: PowershellProceduresOptions = {}): AnyProcedure[] {
  const editionOf = (input: { edition?: PowershellEdition | undefined }): PowershellEdition => input.edition ?? options.edition ?? defaultEdition(options.platform);
  const search = (chosen: PowershellEdition): PowershellSearchOptions => ({ executable: options.executables?.[chosen], env: options.env, platform: options.platform, exists: options.exists });

  /** One tool for each edition and operation, so each span has a fixed name and operation */
  const toolOf = (chosen: PowershellEdition, operation: PowershellOperation): CliTool =>
    defineCliTool({ name: TOOL_NAMES[chosen], resolve: () => requirePowershell(chosen, search(chosen)), operation: () => operation });
  const toolsOf = (chosen: PowershellEdition): Readonly<Record<PowershellOperation, CliTool>> => ({
    invoke: toolOf(chosen, "invoke"),
    processes: toolOf(chosen, "processes"),
    version: toolOf(chosen, "version"),
  });
  const tools: Readonly<Record<PowershellEdition, Readonly<Record<PowershellOperation, CliTool>>>> = { desktop: toolsOf("desktop"), core: toolsOf("core") };

  /** This function starts the wrapper with a script, and gives the values and the messages. */
  const runScript = async (chosen: PowershellEdition, operation: PowershellOperation, run: ScriptRun, limit: number, ctx: ProcedureContext): Promise<PowershellResult> => {
    const env = scriptEnv(run);
    const tool = tools[chosen][operation];
    const result = await tool.call(WRAPPER_ARGS, { timeout: limit, env }, ctx);
    if (programNotFound(result)) {
      const found = findPowershell(chosen, search(chosen));
      throw new ProgramMissingError(POWERSHELL_PROGRAMS[chosen], found === undefined ? [] : [found], result.stderr.trim());
    }
    if (didNotStart(result)) throw new CliToolError(`${TOOL_NAMES[chosen]} did not start: ${result.stderr.trim()}`, result.exitCode, result.stderr);
    // The script of a stopped PowerShell gave no result, so its exit code tells nothing about the script
    if (stopWords(result) !== undefined) throw commandFailure(`${TOOL_NAMES[chosen]} ${operation} failed`, result);
    return readRun(result);
  };

  const invoke = createProcedure()
    .path(["powershell", "invoke"])
    .input(InvokeInputSchema)
    .output(InvokeOutputSchema)
    .meta({
      ...COMMON_META,
      args: ["script"],
      description: "Run a PowerShell script with parameters, and give the objects of its pipeline as JSON values and the messages of its streams",
      // The script can read and change each part of the host, as a program of shell.run can
      effects: { reads: ["process"], writes: ["process"] },
    })
    .handler(async (input: InvokeInput, ctx: ProcedureContext): Promise<InvokeOutput> => {
      const result = await runScript(editionOf(input), "invoke", { script: input.script, params: input.params, depth: input.depth }, input.timeout, ctx);
      return { values: result.values, messages: result.messages };
    })
    .build();

  const processes = createProcedure()
    .path(["powershell", "processes"])
    .input(ProcessesInputSchema)
    .output(ProcessesOutputSchema)
    .meta({
      ...COMMON_META,
      args: ["pid"],
      description: "Give the processes of Windows as data: the id, the parent id, the name, the path, the command line, the start time and the working set",
      effects: { reads: ["process"], writes: [], idempotent: true },
    })
    .handler(async (input: ProcessesInput, ctx: ProcedureContext): Promise<ProcessesOutput> => {
      const params = input.pid === undefined ? {} : { pid: input.pid };
      const result = await runScript(editionOf(input), "processes", { script: PROCESSES_SCRIPT, params, depth: 2 }, input.timeout, ctx);
      return { processes: parseProcessRows(result.values) };
    })
    .build();

  const version = createProcedure()
    .path(["powershell", "version"])
    .input(VersionInputSchema)
    .output(VersionOutputSchema)
    .meta({
      ...COMMON_META,
      args: [],
      description: "Give the version, the edition and the platform of PowerShell, or found false when the host does not have it",
      effects: { reads: ["process"], writes: [], idempotent: true },
    })
    .handler(async (input: VersionInput, ctx: ProcedureContext): Promise<VersionOutput> => {
      const chosen = editionOf(input);
      // A host with no program is an answer, not a failure: no run, and no error span
      if (findPowershell(chosen, search(chosen)) === undefined) return { found: false };
      try {
        const result = await runScript(chosen, "version", { script: VERSION_SCRIPT, depth: 2 }, input.timeout, ctx);
        return { found: true, ...parseVersion(result.values) };
      } catch (error) {
        if (error instanceof ProgramMissingError) return { found: false };
        throw error;
      }
    })
    .build();

  return [invoke, processes, version];
}

/** The procedures of this package with the default programs */
export const powershellProcedures: AnyProcedure[] = createPowershellProcedures();
