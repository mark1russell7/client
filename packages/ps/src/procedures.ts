/**
 * The procedure of `@procedures/ps`.
 *
 * | Procedure | Commands |
 * | --- | --- |
 * | `ps.list` | `ps -ww -o … [-A or -p <ids>]`, then `ps -ww -o pid= -o args= …` for the command lines |
 *
 * Each run is a nested `shell.run` call with a fixed argument list, the runner of
 * `defineCliTool()`. So each run has a span of kind CLIENT, for example `ps list`, a point of the
 * histogram `procedure.cli.duration`, and a failure has a log record in the trace. No span, point
 * or record has a name, a command line or another part of the output.
 *
 * `ps` cannot put a command name with spaces before another column. Thus the command lines come
 * from a second run. A process that starts or ends between the runs has no command line.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, requireProgram, type FindProgramOptions } from "@procedures/shell/cli";
import * as z from "zod";
import { parsePsColumns, parsePsCommands, PS_COLUMNS, type PsColumns } from "./parse.js";
import { PS } from "./programs.js";

/** The settings of the host. The procedure input cannot change them. */
export interface PsProceduresOptions extends FindProgramOptions {
  /** The program. Without it, the search of `programs.ts` finds the program at each call. */
  readonly executable?: string | undefined;
}

/** The maximum count of process ids of one call */
export const MAX_PIDS = 1_000;

const InputSchema = z.object({
  pids: z
    .array(z.number().int().min(1).max(4_194_304))
    .min(1)
    .max(MAX_PIDS)
    .optional()
    .describe("The process ids. Without them, the output has all the processes."),
  commandLine: z.boolean().default(true).describe("True to add the command line of each process (default: true). A command line can hold a secret."),
  timeout: z.number().int().positive().default(30_000).describe("The time limit of each run, in milliseconds (default: 30000)"),
  executable: z.never({ error: "ps takes its program from the host: give executable to createPsModule()" }).optional(),
});
type PsListInput = z.infer<typeof InputSchema>;

/** One process */
export interface PsProcess extends PsColumns {
  /** The command line. It is absent with `commandLine: false`, and for a process that ended between the runs. */
  commandLine?: string;
}

/** The output of `ps.list` */
export interface PsListOutput {
  /** One row for each process. A process id that does not exist gives no row. */
  processes: PsProcess[];
}

const OutputSchema = z.object({
  processes: z.array(
    z.object({
      pid: z.number(),
      ppid: z.number(),
      pgid: z.number(),
      uid: z.number(),
      state: z.string(),
      rssBytes: z.number(),
      elapsedSeconds: z.number(),
      name: z.string(),
      commandLine: z.string().optional(),
    })
  ),
});

/** The `-o` arguments of a list of columns: one `-o name=` for each, so no run has a header line */
function formatArgs(columns: readonly string[]): string[] {
  return columns.flatMap((column) => ["-o", `${column}=`]);
}

/** This function gives the argument list of one run. `-ww` removes the limit of the width. */
export function psArgs(columns: readonly string[], pids?: readonly number[]): string[] {
  return ["-ww", ...formatArgs(columns), ...(pids === undefined ? ["-A"] : ["-p", pids.join(",")])];
}

/** The fixed environment of each run: the numbers and the names do not follow the language of the host */
const ENV: Record<string, string> = { LC_ALL: "C" };

/** This function gives the procedures of this package with the settings of the host. */
export function createPsProcedures(options: PsProceduresOptions = {}): AnyProcedure[] {
  const platform = options.platform ?? process.platform;
  const tool = defineCliTool({
    name: "ps",
    resolve: () => {
      if (platform === "win32") throw new Error("Windows has no ps: use powershell.processes of @procedures/powershell");
      return requireProgram(PS, options);
    },
    operation: () => "list",
    // ps -p ends with code 1 when no process of the list exists
    answerExitCode: (exitCode, args) => exitCode === 1 && args.includes("-p"),
  });

  /** This function starts one run. It gives an empty output for a list of ids with no process. */
  const run = async (args: string[], timeout: number, pids: readonly number[] | undefined, ctx: ProcedureContext): Promise<string> => {
    const result = await tool.call(args, { timeout, env: ENV }, ctx);
    if (result.exitCode === 0) return result.stdout;
    if (pids !== undefined && result.exitCode === 1 && result.stdout.trim() === "" && result.stderr.trim() === "") return "";
    throw new CliToolError(`ps failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
  };

  const list = createProcedure()
    .path(["ps", "list"])
    .input(InputSchema)
    .output(OutputSchema)
    .meta({
      output: "json",
      calls: ["shell.run"],
      fsRoot: { refuse: "ps reads the processes of the whole host, and a root of the files cannot confine it" },
      args: ["pids"],
      description: "Give the processes of Linux or macOS as data: the ids, the user, the state, the memory, the elapsed time, the name and the command line",
      effects: { reads: ["process"], writes: [], idempotent: true },
    })
    .handler(async (input: PsListInput, ctx: ProcedureContext): Promise<PsListOutput> => {
      const columns = parsePsColumns(await run(psArgs(PS_COLUMNS, input.pids), input.timeout, input.pids, ctx));
      if (!input.commandLine || columns.length === 0) return { processes: columns };
      const commands = parsePsCommands(await run(psArgs(["pid", "args"], input.pids), input.timeout, input.pids, ctx));
      return {
        processes: columns.map((row): PsProcess => {
          const commandLine = commands.get(row.pid);
          return commandLine === undefined ? row : { ...row, commandLine };
        }),
      };
    })
    .build();

  return [list];
}

/** The procedures of this package with the default program */
export const psProcedures: AnyProcedure[] = createPsProcedures();
