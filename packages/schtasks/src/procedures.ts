/**
 * The procedures of `@procedures/schtasks`: one procedure for each command of the Windows Task
 * Scheduler CLI that a service manager uses.
 *
 * | Procedure | Command |
 * | --- | --- |
 * | `schtasks.create` | `schtasks /Create /TN <name> /XML <file> [/F]` |
 * | `schtasks.run` | `schtasks /Run /TN <name>` |
 * | `schtasks.end` | `schtasks /End /TN <name>` |
 * | `schtasks.delete` | `schtasks /Delete /TN <name> /F` |
 * | `schtasks.change` | `schtasks /Change /TN <name> /ENABLE` or `/DISABLE` |
 * | `schtasks.query` | `schtasks /Query [/TN <name>] /FO CSV [/V]` |
 *
 * Each procedure starts schtasks with argv through a nested `shell.run` call, the runner of
 * `defineCliTool()`. So each command has a span of kind CLIENT, for example `schtasks query`. It
 * also has a point of the histogram `procedure.cli.duration`. A failure also has a log record in
 * the trace. No span, point or record has a task name, a path or the output of schtasks.
 *
 * The program comes from the host, not from the input: the `executable` option of
 * `createSchtasksModule()`, then `schtasks.exe` in the `System32` folder of Windows. With the full
 * path, a `schtasks.exe` in the working folder or early on the `PATH` cannot replace it.
 */

import { existsSync } from "node:fs";
import { win32 } from "node:path";
import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, type CliTool } from "@procedures/shell/cli";
import * as z from "zod";
import { changeArgs, createArgs, deleteArgs, endArgs, queryArgs, runArgs, schtasksOperation, TASK_FILE, TASK_FOLDER, TASK_NAME } from "./argv.js";
import { parseQueryCsv, type ScheduledTaskRow } from "./parse.js";

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface SchtasksProceduresOptions {
  /** The schtasks program. The default is `schtasks.exe` in the `System32` folder of Windows. */
  readonly executable?: string | undefined;
}

/**
 * This function gives the schtasks program: the explicit value, then `schtasks.exe` in the
 * `System32` folder of `SystemRoot`, then `schtasks` on the `PATH`.
 */
export function schtasksExecutable(explicit?: string): string {
  if (explicit !== undefined) return explicit;
  if (process.platform !== "win32") return "schtasks";
  const system = win32.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "schtasks.exe");
  return existsSync(system) ? system : "schtasks";
}

/**
 * True when an exit code is an answer: exit code 1 of a query of one name. The program gives this
 * code for a task that does not exist. It also gives it when the user cannot read the task. The
 * span then has no error.
 */
export function schtasksAnswerExitCode(exitCode: number, args: readonly string[]): boolean {
  return exitCode === 1 && schtasksOperation(args) === "query" && args.includes("/TN ");
}

/** The reason that a root of the files cannot confine a schtasks procedure */
const ROOT_REFUSAL = "a scheduled task runs a program as a user of the host, and Task Scheduler is outside the root";

/** The time limit of each command, in milliseconds */
const timeout = z.number().int().positive().default(30_000).describe("The time limit, in milliseconds (default: 30000)");

/** The program comes from the host: an input that names one is refused */
const executable = z
  .never({ error: "schtasks takes its program from the host: give executable to createSchtasksModule()" })
  .optional();

const taskName = z
  .string()
  .regex(TASK_NAME, "a task name with its folders, for example Backup or \\Tools\\Backup, with none of / : * ? \" < > |, and not first -")
  .describe("The task name, with its folders, for example \\Tools\\Backup");

const NameInputSchema = z.object({ name: taskName, timeout, executable });
type NameInput = z.infer<typeof NameInputSchema>;

const CreateInputSchema = z.object({
  name: taskName,
  xmlFile: z
    .string()
    .regex(TASK_FILE, "an absolute Windows path, for example C:\\tasks\\backup.xml")
    .describe("The absolute path of the task file (XML). encodeTaskXml() gives the bytes of the file."),
  replace: z.boolean().default(true).describe("Replace a task of the same name (/F). False: fail when the task exists."),
  timeout,
  executable,
});
type CreateInput = z.infer<typeof CreateInputSchema>;

const ChangeInputSchema = z.object({
  name: taskName,
  enabled: z.boolean().describe("True: enable the task (/ENABLE). False: disable it (/DISABLE)."),
  timeout,
  executable,
});
type ChangeInput = z.infer<typeof ChangeInputSchema>;

const QueryInputSchema = z.object({
  name: z
    .union([taskName, z.string().regex(TASK_FOLDER, "a task folder, for example \\ or \\Tools\\")])
    .optional()
    .describe("A task name, or a folder that ends with \\. Without it, the query gives all the tasks."),
  verbose: z.boolean().default(true).describe("Give the verbose columns (/V): the last run, the last result, the program and the user"),
  timeout,
  executable,
});
type QueryInput = z.infer<typeof QueryInputSchema>;

/** The output of a command that changes a task */
export interface TaskCommandOutput {
  /** The task name of the input */
  name: string;
  /** The message of schtasks, for example `SUCCESS: The scheduled task "Backup" has successfully been created.` */
  message: string;
}
const TaskCommandOutputSchema = z.object({ name: z.string(), message: z.string() });

/** The output of `schtasks.query` */
export interface QueryTasksOutput {
  /** False when the task or the folder of the name does not exist, or the user cannot read it */
  found: boolean;
  /** One row for each task */
  tasks: ScheduledTaskRow[];
  /** The message of schtasks when `found` is false */
  message?: string;
}
const TaskRowSchema = z.object({
  name: z.string(),
  folder: z.string(),
  status: z.enum(["ready", "running", "disabled", "queued", "other"]),
  statusText: z.string(),
  nextRunTime: z.string().optional(),
  lastRunTime: z.string().optional(),
  lastResult: z.number().optional(),
  enabled: z.boolean().optional(),
  taskToRun: z.string().optional(),
  runAsUser: z.string().optional(),
  fields: z.record(z.string(), z.string()),
});
const QueryTasksOutputSchema = z.object({ found: z.boolean(), tasks: z.array(TaskRowSchema), message: z.string().optional() });

/**
 * True when the output of `shell.run` tells that the program did not start. `shell.run` gives
 * exit code 1 and the error of the start as the standard error, for example `spawn schtasks ENOENT`.
 */
function didNotStart(result: { exitCode: number; stdout: string; stderr: string }): boolean {
  return result.exitCode === 1 && result.stdout === "" && /^spawn .+ E[A-Z0-9]+$/.test(result.stderr.trim());
}

/** This function starts a command that changes a task, and gives the message of schtasks. A failure throws `CliToolError`. */
async function changeTask(tool: CliTool, name: string, args: readonly string[], limit: number, ctx: ProcedureContext): Promise<TaskCommandOutput> {
  const stdout = await tool.output(args, { timeout: limit }, ctx);
  return { name, message: stdout.trim() };
}

/** The metadata that each procedure of this package shares */
const COMMON_META = { args: ["name"], output: "json", calls: ["shell.run"], fsRoot: { refuse: ROOT_REFUSAL } } as const;

/**
 * This function gives the procedures of this package with the settings of the host. The program
 * is `executable`, or the default of `schtasksExecutable()` at each call.
 */
export function createSchtasksProcedures(options: SchtasksProceduresOptions = {}): AnyProcedure[] {
  const tool = defineCliTool({
    name: "schtasks",
    resolve: () => schtasksExecutable(options.executable),
    operation: schtasksOperation,
    answerExitCode: schtasksAnswerExitCode,
  });

  const create = createProcedure()
    .path(["schtasks", "create"])
    .input(CreateInputSchema)
    .output(TaskCommandOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Create a scheduled task from its task file (XML), or replace a task of the same name",
      // The task starts its program later, as the user of the task file
      effects: { reads: ["fs", "schtasks"], writes: ["schtasks", "process"], idempotent: true },
    })
    .handler((input: CreateInput, ctx: ProcedureContext) => changeTask(tool, input.name, createArgs(input), input.timeout, ctx))
    .build();

  const run = createProcedure()
    .path(["schtasks", "run"])
    .input(NameInputSchema)
    .output(TaskCommandOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Start a scheduled task now",
      effects: { reads: ["schtasks"], writes: ["schtasks", "process"] },
    })
    .handler((input: NameInput, ctx: ProcedureContext) => changeTask(tool, input.name, runArgs(input.name), input.timeout, ctx))
    .build();

  const end = createProcedure()
    .path(["schtasks", "end"])
    .input(NameInputSchema)
    .output(TaskCommandOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Stop the program of a scheduled task that runs",
      effects: { reads: ["schtasks"], writes: ["schtasks", "process"], idempotent: true },
    })
    .handler((input: NameInput, ctx: ProcedureContext) => changeTask(tool, input.name, endArgs(input.name), input.timeout, ctx))
    .build();

  const remove = createProcedure()
    .path(["schtasks", "delete"])
    .input(NameInputSchema)
    .output(TaskCommandOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Delete a scheduled task, with no prompt (/F)",
      effects: { reads: ["schtasks"], writes: ["schtasks"], destructive: true },
    })
    .handler((input: NameInput, ctx: ProcedureContext) => changeTask(tool, input.name, deleteArgs(input.name), input.timeout, ctx))
    .build();

  const change = createProcedure()
    .path(["schtasks", "change"])
    .input(ChangeInputSchema)
    .output(TaskCommandOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Enable or disable a scheduled task",
      effects: { reads: ["schtasks"], writes: ["schtasks"], idempotent: true, destructive: false },
    })
    .handler((input: ChangeInput, ctx: ProcedureContext) => changeTask(tool, input.name, changeArgs(input.name, input.enabled), input.timeout, ctx))
    .build();

  const query = createProcedure()
    .path(["schtasks", "query"])
    .input(QueryInputSchema)
    .output(QueryTasksOutputSchema)
    .meta({
      ...COMMON_META,
      description: "Give the scheduled tasks as data: the name, the status, the next and last run, the last result, the program and the user",
      effects: { reads: ["schtasks"], writes: [], idempotent: true },
    })
    .handler(async (input: QueryInput, ctx: ProcedureContext): Promise<QueryTasksOutput> => {
      const args = queryArgs({ name: input.name, verbose: input.verbose });
      const result = await tool.call(args, { timeout: input.timeout }, ctx);
      if (didNotStart(result)) throw new CliToolError(`schtasks did not start: ${result.stderr.trim()}`, result.exitCode, result.stderr);
      if (schtasksAnswerExitCode(result.exitCode, args)) return { found: false, tasks: [], message: result.stderr.trim() };
      if (result.exitCode !== 0) {
        throw new CliToolError(`schtasks /Query failed (exit ${result.exitCode}): ${result.stderr.trim()}`, result.exitCode, result.stderr);
      }
      return { found: true, tasks: parseQueryCsv(result.stdout) };
    })
    .build();

  return [create, run, end, remove, change, query];
}

/** The procedures of this package with the default program */
export const schtasksProcedures: AnyProcedure[] = createSchtasksProcedures();
