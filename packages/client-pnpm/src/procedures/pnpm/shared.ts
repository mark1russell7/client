/**
 * The way every pnpm procedure runs pnpm: an argument list through `shell.run`, no shell. The
 * runner is `defineCliTool()` of `@procedures/shell/cli`.
 *
 * Before, each procedure joined its arguments into one string for `shell.exec`, which runs a
 * shell, so a package name such as `x & calc` ran a second command (deep dive WRP-5).
 *
 * On Windows, `pnpm` is often a `.cmd` file, and Node runs a `.cmd` file only through a shell.
 * So the helper finds the real program: a `pnpm.exe` (the standalone pnpm), or the `pnpm.cjs`
 * script that the `.cmd` file starts, run with Node.
 *
 * A host can give a lease: the program and the first arguments of a command that runs pnpm, for
 * example a program that holds memory for the install. The lease is data, and the command stays an
 * argument list.
 *
 * Each command has the telemetry of the runner: a span such as `pnpm install`, a point of the
 * histogram `procedure.cli.duration` and, for a failure, a log record. The operation is the pnpm
 * command, and the attribute `procedure.pnpm.lease` tells if a lease runs it.
 */

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { jobLeaseOf, type ProcedureContext } from "@procedures/client";
import { defineCliTool, execPathProgram, findInPath, nodeScript, parseJsonDocument, type CliProgram, type CliTool } from "@procedures/shell/cli";
import { z } from "zod";
import type { PnpmCommandOutput, PnpmJsonOutput } from "../../types.js";

/**
 * A value that pnpm reads as an argument (a package, a script, a path). It must not start with "-",
 * and it must have text: `pnpm add ""` of pnpm 12 runs with no output and no end.
 */
export function pnpmArg(name: string, value: string): string {
  if (value.trim() === "") throw new Error(`Invalid ${name}: it has no text`);
  return pnpm.arg(name, value);
}

/** The selection of the workspace packages of a command (roadmap R41). */
export interface PnpmSelection {
  filter?: string[] | undefined;
  recursive?: boolean | undefined;
}

/**
 * The selection options, before the command: `--filter=<selector>` for each selector, and
 * `--recursive`. With "=", pnpm reads each selector as the value of `--filter`, also when it
 * starts with "-" or "!".
 */
export function selectionArgs(input: PnpmSelection): string[] {
  const args = (input.filter ?? []).map((selector) => `--filter=${selector}`);
  if (input.recursive) args.push("--recursive");
  return args;
}

/** The program and the first arguments that start pnpm without a shell. */
export function resolvePnpm(): { command: string; prefix: string[] } {
  // When pnpm runs this process, npm_execpath is its script, or its executable from pnpm 12 on
  const fromExecPath = execPathProgram({ script: /pnpm\.c?js$/, executable: /(^|[\\/])pnpm(\.exe)?$/i });
  if (fromExecPath) return fromExecPath;
  if (process.platform !== "win32") {
    return { command: "pnpm", prefix: [] };
  }
  const found = findInPath((dir) => {
    if (existsSync(join(dir, "pnpm.exe"))) return { command: join(dir, "pnpm.exe"), prefix: [] };
    const script = join(dir, "node_modules", "pnpm", "bin", "pnpm.cjs");
    return existsSync(script) ? nodeScript(script) : undefined;
  });
  if (found) return found;
  const execPath = process.env["npm_execpath"];
  throw new Error(`pnpm was not found: install pnpm, or run this from a pnpm script (npm_execpath: ${execPath ?? "not set"})`);
}

/** This function gives true when the npm package name is the name of a package that holds a pnpm program. */
function isPnpmPackage(name: unknown): boolean {
  return name === "pnpm" || (typeof name === "string" && name.startsWith("@pnpm/exe"));
}

/** This function gives the version in the `package.json` of the pnpm package that holds the program file, or undefined. */
function pnpmPackageVersion(file: string): string | undefined {
  let real: string;
  try {
    real = realpathSync(file);
  } catch {
    return undefined;
  }
  // The executable of pnpm 12 is in the folder of its package, and pnpm.cjs is in the bin folder
  for (const dir of [dirname(real), dirname(dirname(real))]) {
    const manifest = join(dir, "package.json");
    if (!existsSync(manifest)) continue;
    try {
      const data = JSON.parse(readFileSync(manifest, "utf8")) as { name?: unknown; version?: unknown };
      if (isPnpmPackage(data.name) && typeof data.version === "string") return data.version;
    } catch {
      continue;
    }
  }
  return undefined;
}

/** The largest shell shim that `shimTarget` reads, as in pnpm. */
const MAX_SHELL_SHIM_BYTES = 64 * 1024;

/**
 * This function gives the target of a global shim of pnpm 12, or undefined for a file that is not
 * a shim. A shim is a copy of the pnpm executable. The file `.pnpm-shim-v1-<name>-target` beside
 * it holds the path of its target: UTF-16 on Windows, the raw bytes on other systems. An older
 * shim is a shell script with the line `# cmd-shim-target=<path>`. A target `pkg:<package>` has no
 * installed program.
 */
function shimTarget(file: string): string | undefined {
  const dir = dirname(file);
  const sidecar = join(dir, `.pnpm-shim-v1-${basename(file).replace(/\.exe$/i, "")}-target`);
  let target: string | undefined;
  try {
    if (existsSync(sidecar)) {
      const bytes = readFileSync(sidecar);
      // A path of Linux or macOS has no NUL byte, and UTF-16 has one in each ASCII character
      target = bytes.toString(bytes.includes(0) ? "utf16le" : "utf8");
    } else if (statSync(file).size <= MAX_SHELL_SHIM_BYTES) {
      const marker = "# cmd-shim-target=";
      const line = readFileSync(file, "utf8").split(/\r?\n/).findLast((text) => text.startsWith(marker));
      target = line?.slice(marker.length);
    }
  } catch {
    return undefined;
  }
  return target === undefined || target === "" || target.startsWith("pkg:") ? undefined : resolve(dir, target);
}

/**
 * This function gives the version of the pnpm that `resolvePnpm` finds. It reads the
 * `package.json` of the pnpm package of the program, and it starts no program. For a global shim
 * of pnpm 12, it reads the package of the target of the shim. It gives `undefined` when it finds no
 * pnpm, or no `package.json` of a pnpm package.
 *
 * `pnpm --version` reads the configuration of the working folder. Its `packageManager` field can
 * make pnpm download and start a different pnpm. Thus this function does not start pnpm.
 */
export function installedPnpmVersion(): string | undefined {
  let program: { command: string; prefix: string[] };
  try {
    program = resolvePnpm();
  } catch {
    return undefined;
  }
  // A script of pnpm runs with Node: the file of pnpm is the first argument
  let file = program.prefix[0] ?? program.command;
  if (!isAbsolute(file)) {
    const name = file;
    const found = findInPath((dir) => (existsSync(join(dir, name)) ? { command: join(dir, name), prefix: [] } : undefined));
    if (found === undefined) return undefined;
    file = found.command;
  }
  const version = pnpmPackageVersion(file);
  if (version !== undefined) return version;
  const target = shimTarget(file);
  return target === undefined ? undefined : pnpmPackageVersion(target);
}

/**
 * The name of the attribute that tells if a lease runs the command: true or false. The span and
 * each metric point of a pnpm command have it, so a query counts the installs with no lease.
 */
export const PNPM_LEASE_ATTRIBUTE = "procedure.pnpm.lease";

/** The words of the pnpm commands of this package. The operation of each command is one of them. */
export const PNPM_OPERATIONS = ["install", "add", "remove", "link", "run", "store", "exec", "list", "why", "outdated", "update", "pack"] as const;

/** The operation of a pnpm command */
export type PnpmOperation = (typeof PNPM_OPERATIONS)[number];

/**
 * This function gives the operation of the arguments of a pnpm command: its first word that is not
 * an option, for example `install`. The selection options (`--filter=<selector>`, `--recursive`)
 * come before it. It gives undefined for a word that is not a command of this package, so a value
 * of a caller never goes into the telemetry.
 */
export function pnpmOperation(args: readonly string[]): PnpmOperation | undefined {
  const word = args.find((arg) => !arg.startsWith("-"));
  return (PNPM_OPERATIONS as readonly string[]).includes(word ?? "") ? (word as PnpmOperation) : undefined;
}

/** The parts of the definition of the pnpm runner for its telemetry. `pnpm outdated` exits with 1 when a package is outdated: that is an answer. An error document is none. */
const PNPM_TELEMETRY = {
  name: "pnpm",
  operation: pnpmOperation,
  answerExitCode: (exitCode: number, args: readonly string[], stdout?: string): boolean =>
    exitCode === 1 && pnpmOperation(args) === "outdated" && (stdout === undefined || pnpmErrorOf(lastJsonDocument(stdout)) === undefined),
} as const;

/** The runner of pnpm. It finds pnpm at each command. */
const pnpm = defineCliTool({ ...PNPM_TELEMETRY, resolve: resolvePnpm, attributes: { [PNPM_LEASE_ATTRIBUTE]: false } });

/** The settings that a host gives to the commands of pnpm that change the dependencies. */
export interface PnpmHostOptions {
  /**
   * The lease: the program and the first arguments of a command that runs pnpm, for example a
   * program that holds memory for the install. With the lease `["lease", "run", "--"]`,
   * `pnpm install` runs as `lease run -- <pnpm> install`. Each word is one argument, and no shell
   * reads them. Without a lease, pnpm runs directly.
   */
  readonly lease?: readonly string[] | undefined;
}

/**
 * This function gives the words of a lease after a check: the program, then its first arguments.
 * It throws for a lease with no program, and for a word that is not a string with text.
 */
export function checkPnpmLease(lease: readonly string[]): [string, ...string[]] {
  const words: readonly unknown[] = Array.isArray(lease) ? lease : [];
  if (words.length === 0) throw new Error("The lease of pnpm has no program: give at least one word, or give no lease");
  if (!words.every((word): word is string => typeof word === "string" && word !== "")) {
    throw new Error("Each word of the lease of pnpm is a string with text");
  }
  return [...words] as [string, ...string[]];
}

/** This function gives the program that runs `program` under a lease: the lease, then the program and its first arguments. */
function leasedProgram(program: CliProgram, lease: readonly string[]): CliProgram {
  const [command, ...first] = checkPnpmLease(lease);
  return { command, prefix: [...first, program.command, ...program.prefix] };
}

/** The runner of pnpm under a lease, or the plain runner for no lease. It finds pnpm at each command. */
function pnpmTool(lease: readonly string[] | undefined): CliTool {
  if (lease === undefined) return pnpm;
  return defineCliTool({ ...PNPM_TELEMETRY, resolve: () => leasedProgram(resolvePnpm(), lease), attributes: { [PNPM_LEASE_ATTRIBUTE]: true } });
}

/**
 * This function runs `pnpm <args>` and gives its result. It does not throw for a failed command.
 * With `options.lease`, that lease runs pnpm. Else the lease of the job of the call runs it, when the
 * host has one (`jobLeaseInterceptor`). The time limit of `input` includes the wait for the lease.
 */
export async function runPnpm(
  args: string[],
  input: { cwd?: string | undefined; timeout?: number | undefined },
  ctx: ProcedureContext,
  options: PnpmHostOptions = {}
): Promise<PnpmCommandOutput> {
  // The tool puts the lease before pnpm, so its context has no metadata: a command never gets two leases
  return pnpmTool(options.lease ?? jobLeaseOf(ctx.metadata)).run(args, { cwd: input.cwd, timeout: input.timeout }, { client: ctx.client });
}

/**
 * This function gives the JSON document at the end of a pnpm output. `pnpm pack` first writes the
 * output of the scripts of the package, so the document starts at the first line with "{" or "["
 * from which the rest is JSON. Output with no such line gives undefined.
 */
function lastJsonDocument(stdout: string): unknown {
  const text = stdout.trimEnd();
  for (const { index } of text.matchAll(/^[{[]/gm)) {
    const data = parseJsonDocument(text.slice(index));
    if (data !== undefined) return data;
  }
  return undefined;
}

/** The error document of pnpm. A package with the name `error` in a list has no text `code`. */
const ERROR_DOCUMENT = z.object({ error: z.object({ code: z.string(), message: z.string().optional() }) });

/**
 * This function gives the text of an error document of pnpm, or undefined for another document.
 * When a command asks for JSON, pnpm 12 writes its own failure as JSON to the standard output:
 * `{"error":{"code":"ERR_PNPM_...","message":"..."}}`.
 */
function pnpmErrorOf(data: unknown): string | undefined {
  const read = ERROR_DOCUMENT.safeParse(data);
  if (!read.success) return undefined;
  const { code, message } = read.data.error;
  return message === undefined ? code : `${code}: ${message}`;
}

/**
 * This function runs `pnpm <args>` for a command that writes JSON, and gives `data`: the JSON
 * document at the end of the standard output. It does not throw.
 *
 * An error document of pnpm is no `data`: the result is a failure, and `dataError` has the text of
 * the error. A success with no JSON document also has a `dataError`, so the loss of the data shows.
 */
export async function runPnpmJson(
  args: string[],
  input: { cwd?: string | undefined; timeout?: number | undefined },
  ctx: ProcedureContext
): Promise<PnpmJsonOutput> {
  let error: string | undefined;
  const result = await pnpm.runJson(args, { cwd: input.cwd, timeout: input.timeout }, ctx, (stdout) => {
    const data = lastJsonDocument(stdout);
    error = pnpmErrorOf(data);
    return error === undefined ? data : undefined;
  });
  if (error !== undefined) return { ...result, success: false, dataError: error };
  if (result.success && result.data === undefined) return { ...result, dataError: "The output of pnpm has no JSON document" };
  return result;
}
