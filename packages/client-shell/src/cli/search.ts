/**
 * The search for a program on the host, with no shell: an explicit path, then the environment
 * variables of the program, then its folder variables, its install paths and the folders of the
 * `PATH`. The adapters of local engines (`@procedures/ocr`, `@procedures/speech`) describe each
 * program as a `ProgramSpec`. The search does not download a program.
 */

import { posix, win32 } from "node:path";
import type { CommandOutcome } from "../command/outcome.js";
import { isProgram, pathFolders } from "../command/program.js";

/** The environment of the search. */
export type ProgramEnv = Readonly<Record<string, string | undefined>>;

/** A different program with the same name, for example the `pdftotext` of Xpdf. */
export interface OtherProgram {
  /** The name of the other program, for the error, for example `Xpdf`. */
  readonly name: string;
  /** This function gives `true` when the output of a failed run comes from the other program. */
  readonly matches: (output: string) => boolean;
}

/** The description of a program for the search. */
export interface ProgramSpec {
  /** The name of the program, without `.exe`, for example `tesseract`. */
  readonly name: string;
  /** The environment variables that give the path of the program, in order. */
  readonly env: readonly string[];
  /** The environment variables that give the folder of the program, in order. */
  readonly folderEnv?: readonly string[] | undefined;
  /** This function gives the install paths of the program on an operating system, in order. */
  readonly installed: (platform: NodeJS.Platform, env: ProgramEnv) => readonly string[];
  /** The text that tells how to install the program, for the error. */
  readonly install: string;
  /** The different programs with the same name. A runner can tell them apart from the output of a failed run. */
  readonly others?: readonly OtherProgram[] | undefined;
}

/** The options of the search. Each one has a default from the host. */
export interface FindProgramOptions {
  /** The environment (default: `process.env`). */
  readonly env?: ProgramEnv | undefined;
  /** The operating system (default: `process.platform`). */
  readonly platform?: NodeJS.Platform | undefined;
  /** The function that tells if a path is a program (default: `isProgram`, a file that the system can start). */
  readonly exists?: ((path: string) => boolean) | undefined;
}

/** The folders of Homebrew on macOS. An app that starts from the Finder does not have them on the `PATH`. */
export const HOMEBREW_FOLDERS: readonly string[] = ["/opt/homebrew/bin", "/usr/local/bin"];

/** This function gives the two `Program Files` folders of Windows, from the environment or their default paths. */
export function programFilesFolders(env: ProgramEnv): string[] {
  return [env["ProgramFiles"] ?? env["PROGRAMFILES"] ?? "C:\\Program Files", env["ProgramFiles(x86)"] ?? env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)"];
}

/**
 * This function gives the paths that the search examines for a program, in order. The order is
 * the folders of the `folderEnv` variables, the install paths, then the folders of the `PATH`.
 */
export function programCandidates(spec: ProgramSpec, platform: NodeJS.Platform, env: ProgramEnv): string[] {
  const windows = platform === "win32";
  const path = windows ? win32 : posix;
  const file = windows ? `${spec.name}.exe` : spec.name;
  const folders = (spec.folderEnv ?? []).map((name) => env[name]).filter((value): value is string => value !== undefined && value.length > 0);
  return [...folders.map((folder) => path.join(folder, file)), ...spec.installed(platform, env), ...pathFolders(env, platform).map((folder) => path.join(folder, file))];
}

/**
 * This function finds a program. The order is `executable`, then the `env` variables of the spec,
 * then `programCandidates`. It gives `undefined` when it finds none. It does not examine the
 * value of `executable` or of an `env` variable.
 */
export function findProgram(spec: ProgramSpec, options: FindProgramOptions & { readonly executable?: string | undefined } = {}): string | undefined {
  if (options.executable !== undefined && options.executable.length > 0) return options.executable;
  const env = options.env ?? process.env;
  for (const name of spec.env) {
    const value = env[name];
    if (value !== undefined && value.length > 0) return value;
  }
  const exists = options.exists ?? isProgram;
  return programCandidates(spec, options.platform ?? process.platform, env).find((candidate) => exists(candidate));
}

/** The fields of a result that `programNotFound` reads. */
type StartFields = Pick<CommandOutcome, "errorCode"> & { readonly exitCode?: number | undefined; readonly stdout?: string | undefined; readonly stderr?: string | undefined };

/**
 * True when a command did not start because its program is not there. The field `errorCode` of the result tells it.
 *
 * Deprecated: the function also takes a result with no `errorCode`. It then reads the text of the standard error, for
 * example `spawn tesseract ENOENT`. A program can write such a text too. Thus a later version reads only `errorCode`.
 */
export function programNotFound(result: StartFields): boolean {
  if (result.errorCode !== undefined) return result.errorCode === "ENOENT";
  return result.exitCode === 1 && result.stdout === "" && /^spawn .+ ENOENT$/.test((result.stderr ?? "").trim());
}

/** The error of a program that is not on the host, or that is a different program with the same name. */
export class ProgramMissingError extends Error {
  /** The code of the error, for a check without `instanceof`. A package can give its own code. */
  readonly code: string = "PROGRAM_MISSING";
  /** The name of the program, for example `tesseract`. */
  readonly tool: string;
  /** The paths that the search examined, in order. */
  readonly searched: readonly string[];
  /** The name of the different program that the search found, for example `Xpdf`, or `undefined`. */
  readonly other: string | undefined;

  override readonly name: string = "ProgramMissingError";
  /**
   * The `cause` is the error of a start that failed. The `other` is the name of a different
   * program with the same name at `searched[0]`, for example `Xpdf`.
   */
  constructor(spec: ProgramSpec, searched: readonly string[], cause?: string, other?: string) {
    const variables = [...spec.env, ...(spec.folderEnv ?? [])].join(" or ");
    const fix = variables === "" ? `Install ${spec.install}.` : `Install ${spec.install}, or set ${variables}.`;
    if (other !== undefined) {
      super(`The program ${spec.name} at ${searched[0] ?? "the path of the search"} is the program of ${other}, and this package cannot use it. ${fix}`);
    } else {
      const reason = cause === undefined ? `The search examined ${searched.length} paths.` : `It did not start: ${cause}.`;
      super(`The program ${spec.name} is not on this host. ${reason} ${fix}`);
    }
    this.tool = spec.name;
    this.searched = searched;
    this.other = other;
  }
}

/** This function finds a program, as `findProgram` does. It throws a `ProgramMissingError` when it finds none. */
export function requireProgram(spec: ProgramSpec, options: FindProgramOptions & { readonly executable?: string | undefined } = {}): string {
  const found = findProgram(spec, options);
  if (found !== undefined) return found;
  throw new ProgramMissingError(spec, programCandidates(spec, options.platform ?? process.platform, options.env ?? process.env));
}
