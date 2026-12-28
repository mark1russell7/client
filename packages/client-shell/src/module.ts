/**
 * Module (no side effects): the procedures of this package as data, for `createRegistry()`.
 *
 * Procedure Registration for shell operations
 */

import { definePackage, createProcedure, type Effects, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import { shellRun } from "./procedures/shell/run.js";
import { shellExec } from "./procedures/shell/exec.js";
import { shellWhich } from "./procedures/shell/which.js";
import { shellStream } from "./procedures/shell/stream.js";
import { shellLockRead } from "./procedures/shell/lock/read.js";
import { readCommandLine } from "./command/parse.js";
import { estimateStarts, programCalls } from "./estimate.js";
import {
  ShellRunInputSchema,
  ShellExecInputSchema,
  ShellWhichInputSchema,
  ShellStreamInputSchema,
  ShellParseInputSchema,
  ShellEstimateInputSchema,
  ShellWordsInputSchema,
  ShellLockReadInputSchema,
  type ShellRunInput,
  type ShellRunOutput,
  type ShellExecInput,
  type ShellExecOutput,
  type ShellWhichInput,
  type ShellWhichOutput,
  type ShellParseInput,
  type ShellParseOutput,
  type ShellEstimateInput,
  type ShellWordsInput,
  type ShellWordsOutput,
  type ShellEstimateOutput,
  type ShellLockReadInput,
  type ShellLockReadOutput,
  ShellRunOutputSchema,
  ShellExecOutputSchema,
  ShellWhichOutputSchema,
  ShellParseOutputSchema,
  ShellEstimateOutputSchema,
  ShellWordsOutputSchema,
  ShellLockReadOutputSchema,
  ShellStreamItemSchema,
} from "./types.js";

/**
 * The effects of a procedure that runs a program that its caller chooses. The program can read
 * and change anything, so "process" names both. A caller of these procedures declares what its
 * program does.
 */
const RUNS_PROGRAM: Effects = { reads: ["process"], writes: ["process"] };

// Procedure definitions
const shellRunProcedure = createProcedure()
  .path(["shell", "run"])
  .input(ShellRunInputSchema)
  .output(ShellRunOutputSchema)
  .meta({
    description: "Run a command with arguments",
    args: ["command"],
    shorts: { cwd: "C", timeout: "t" },
    output: "json",
    effects: RUNS_PROGRAM,
    // Under a root of the host: only the nested call of a confined procedure that names shell.run
    fsRoot: { cwd: "cwd", program: true },
  })
  .handler(async (input: ShellRunInput, ctx): Promise<ShellRunOutput> => {
    return shellRun(input, ctx);
  })
  .build();

const shellExecProcedure = createProcedure()
  .path(["shell", "exec"])
  .input(ShellExecInputSchema)
  .output(ShellExecOutputSchema)
  .meta({
    description: "Execute command string via shell",
    args: ["command"],
    shorts: { cwd: "C", timeout: "t" },
    output: "json",
    effects: RUNS_PROGRAM,
    fsRoot: { refuse: "it runs a command line in a shell, and the command can reach each folder of the host" },
  })
  .handler(async (input: ShellExecInput, ctx): Promise<ShellExecOutput> => {
    return shellExec(input, ctx);
  })
  .build();

const shellWhichProcedure = createProcedure()
  .path(["shell", "which"])
  .input(ShellWhichInputSchema)
  .output(ShellWhichOutputSchema)
  .meta({
    description: "Find the path to a command",
    args: ["command"],
    shorts: {},
    output: "json",
    // A fixed program (`where` or `which`) reads the folders of PATH and changes nothing
    effects: { reads: ["fs"], writes: [] },
    fsRoot: { refuse: "it reads the folders of PATH, and they are outside the root" },
  })
  .handler(async (input: ShellWhichInput, ctx): Promise<ShellWhichOutput> => {
    return shellWhich(input, ctx);
  })
  .build();

const shellStreamProcedure = createProcedure()
  .path(["shell", "stream"])
  .input(ShellStreamInputSchema)
  .output(ShellStreamItemSchema)
  .meta({
    description: "Run a command and stream each output line as it arrives",
    args: ["command"],
    shorts: { cwd: "C", timeout: "t" },
    output: "json",
    streaming: true,
    // A program can print without an end (tail -f, a server): roadmap R15
    stream: { unbounded: true },
    effects: RUNS_PROGRAM,
    fsRoot: { cwd: "cwd", program: true },
  })
  .handler(shellStream)
  .build();

const shellParseProcedure = createProcedure()
  .path(["shell", "parse"])
  .input(ShellParseInputSchema)
  .output(ShellParseOutputSchema)
  .meta({
    description: "Read a POSIX command line into the argument list of each command, without a shell. A form with no exact reading gives a reason and no words",
    args: ["command"],
    shorts: {},
    output: "json",
    // A calculation on the text: no program starts and no file is read
    effects: { reads: [], writes: [] },
    fsRoot: {},
  })
  .handler(async (input: ShellParseInput): Promise<ShellParseOutput> => readCommandLine(input.command))
  .build();

const shellEstimateProcedure = createProcedure()
  .path(["shell", "estimate"])
  .input(ShellEstimateInputSchema)
  .output(ShellEstimateOutputSchema)
  .meta({
    description: "Estimate the process starts of a bash command from its text, before it runs",
    args: ["command"],
    shorts: {},
    output: "json",
    // A calculation on the text: no program starts and no file is read
    effects: { reads: [], writes: [] },
    fsRoot: {},
  })
  .handler(async (input: ShellEstimateInput): Promise<ShellEstimateOutput> => estimateStarts(input.command))
  .build();

const shellWordsProcedure = createProcedure()
  .path(["shell", "words"])
  .input(ShellWordsInputSchema)
  .output(ShellWordsOutputSchema)
  .meta({
    description: "Read the words of each call of one program in the text of a bash command, before it runs",
    args: ["command", "program"],
    shorts: {},
    output: "json",
    // A calculation on the text: no program starts and no file is read
    effects: { reads: [], writes: [] },
    fsRoot: {},
  })
  .handler(async (input: ShellWordsInput): Promise<ShellWordsOutput> => ({ calls: programCalls(input.command, input.program) }))
  .build();

const shellLockReadProcedure = createProcedure()
  .path(["shell", "lock", "read"])
  .input(ShellLockReadInputSchema)
  .output(ShellLockReadOutputSchema)
  .meta({
    description: "Read a lock file: its owner, its age, and whether a waiter can remove it. It changes nothing",
    args: ["path"],
    shorts: {},
    output: "json",
    effects: { reads: ["fs"], writes: [] },
    fsRoot: { paths: ["path"] },
  })
  .handler(async (input: ShellLockReadInput): Promise<ShellLockReadOutput> => shellLockRead(input))
  .build();

const shellPackage: PackageDefinition = definePackage("@procedures/shell", [
    shellRunProcedure,
    shellExecProcedure,
    shellWhichProcedure,
    shellStreamProcedure,
    shellParseProcedure,
    shellEstimateProcedure,
    shellWordsProcedure,
    shellLockReadProcedure,
  ]);

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Importing this
 * file registers nothing. (`register.ts` registers the same procedures in the global registry.)
 */
export const shellModule: ProcedureModule = shellPackage.module;

export default shellModule;

/**
 * This function registers the procedures of @procedures/shell, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */
export const registerShellProcedures: PackageDefinition["register"] = shellPackage.register;
