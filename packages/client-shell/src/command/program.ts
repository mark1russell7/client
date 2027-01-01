/**
 * The file of a program: the one place that answers which file a command starts.
 *
 * On Windows, Node (libuv) looks for a program name with no folder first in the working folder of
 * the child, and only then in the folders of `PATH`. So "run `git` in this cloned repository"
 * started a `git.exe` from the top folder of the repository. The helpers give `spawn` the
 * absolute path from `startFile()`, which searches only the folders of `PATH`. The functions take
 * the operating system, the environment and the file test as inputs, so each system tests them.
 *
 * Each search of this package over `PATH` uses `pathFolders()` and `isProgram()`: `shell.which`, `findProgram()`,
 * `findInPath()` and, on Windows, the start of a command. On POSIX, the system itself searches `PATH` at a start. It also
 * uses the relative folders of `PATH`, and the searches of this package ignore them.
 */

import { accessSync, constants, statSync } from "node:fs";
import { errorMonitor } from "node:events";
import { posix, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { NO_FOLDER_CODE } from "./outcome.js";

/** The options of `programPath`. Each one has a default from the host, so the tests can set it. */
export interface ProgramPathOptions {
  /** The operating system (default: `process.platform`). */
  platform?: NodeJS.Platform | undefined;
  /** The environment of the host, for a child environment with no `PATH` (default: `process.env`). */
  hostEnv?: Readonly<Record<string, string | undefined>> | undefined;
  /** The function that tells if a path is a file (default: `fs.statSync`). */
  isFile?: ((path: string) => boolean) | undefined;
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * This function tells if a path is a file that the system can start. On POSIX, the file must be executable for this
 * process. A folder is no program.
 */
export function isProgram(path: string): boolean {
  if (!isFile(path)) return false;
  if (process.platform === "win32") return true;
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** True for a path with a drive and a separator (`C:\x`), or a UNC path (`\\server\share`). */
function fullyQualified(path: string): boolean {
  return /^(?:[a-zA-Z]:[\\/]|[\\/]{2}[^\\/])/.test(path);
}

/**
 * The value of `PATH` in an environment that Node gives to a child on Windows. The names of the
 * variables have no fixed case there. Node keeps the first name in sorted order (`PATH` before
 * `Path`), and leaves out a variable with no value.
 */
export function windowsPathValue(env: Readonly<Record<string, string | undefined>>): string | undefined {
  const key = Object.keys(env).sort().find((name) => name.toUpperCase() === "PATH");
  return key === undefined ? undefined : env[key];
}

/**
 * The folders of a `PATH` value on Windows, in order, as libuv reads them: a `;` separates two
 * folders, and quotes around a folder are not part of it. The list leaves out an empty folder and
 * a folder that is not fully qualified, because both lead to the working folder.
 */
export function windowsPathFolders(value: string): string[] {
  const folders: string[] = [];
  let start = 0;
  while (start <= value.length) {
    const quote = value[start];
    let from = start;
    if (quote === '"' || quote === "'") {
      const end = value.indexOf(quote, start + 1);
      from = end === -1 ? value.length : end;
    }
    const semicolon = value.indexOf(";", from);
    const end = semicolon === -1 ? value.length : semicolon;
    const folder = value.slice(start, end).replace(/^["']/, "").replace(/["']$/, "");
    if (fullyQualified(folder)) folders.push(folder);
    start = end + 1;
  }
  return folders;
}

/**
 * This function gives the folders of the `PATH` of an environment, in order. It leaves out an empty folder and a folder
 * that is not absolute, because both lead to the working folder.
 */
export function pathFolders(env: Readonly<Record<string, string | undefined>>, platform: NodeJS.Platform = process.platform): string[] {
  if (platform === "win32") return windowsPathFolders(windowsPathValue(env) ?? "");
  return (env["PATH"] ?? "").split(posix.delimiter).filter((folder) => posix.isAbsolute(folder));
}

/** True when a command has a folder part, for example `.\x`, `bin/x` or `C:x`. */
function hasFolder(command: string): boolean {
  return /[\\/:]/.test(command);
}

/**
 * This function gives the file that `command` starts, for `spawn`:
 * - On POSIX, and for a command with a folder part, it gives `command`. The system finds it as before.
 * - On Windows, for a name with no folder, it gives the absolute path of the first match in the
 *   folders of the `PATH` of `env`, the environment of the child. It never looks in the working
 *   folder. It tries the names that libuv tries: the exact name when it has an extension, then
 *   the name with `.com`, then the name with `.exe`.
 * - It gives `undefined` when no folder of `PATH` has the program.
 *
 * When `env` has no `PATH`, libuv uses the `PATH` of the host. This function does the same.
 */
export function programPath(
  command: string,
  env: Readonly<Record<string, string | undefined>>,
  options: ProgramPathOptions = {},
): string | undefined {
  if ((options.platform ?? process.platform) !== "win32") return command;
  // An empty name stays as it is: spawn gives its own error for it
  if (command === "" || hasFolder(command)) return command;
  if (command === ".") return undefined;
  const dot = command.indexOf(".");
  const names = [...(dot !== -1 && dot < command.length - 1 ? [command] : []), `${command}.com`, `${command}.exe`];
  const value = windowsPathValue(env) ?? windowsPathValue(options.hostEnv ?? process.env) ?? "";
  const test = options.isFile ?? isFile;
  for (const folder of windowsPathFolders(value)) {
    for (const name of names) {
      const path = win32.join(folder, name);
      if (test(path)) return path;
    }
  }
  return undefined;
}

/**
 * A folder name that no file system of Windows allows: NTFS refuses `<` and `>` in a name. A path
 * through it does not exist, so a start of it fails with ENOENT and searches no other folder.
 */
const NO_FOLDER = "<not in PATH>";

/**
 * This function gives the file that `startChild` gives to `spawn`. It is the result of
 * `programPath()` when there is one. When no folder of `PATH` has the program, it gives a fully
 * qualified path that does not exist, in the system folder. So the start fails with ENOENT, as for
 * a missing program, and the system does not look in the working folder.
 */
export function startFile(
  command: string,
  env: Readonly<Record<string, string | undefined>>,
  options: ProgramPathOptions = {},
): string {
  // No join: a join would remove a name such as `..`, and the path would be a folder that exists
  return programPath(command, env, options) ?? `${systemProgram(NO_FOLDER, options.hostEnv ?? process.env)}\\${command}`;
}

/** The part of an error of Node that names the file of a start. */
interface StartError {
  message: string;
  stack?: string | undefined;
  syscall?: string | undefined;
  path?: string | undefined;
}

/**
 * When `file` is not `command`, this function changes one start error of `file` to name
 * `command`, as Node names it for a start by name: the `message` (`spawn git ENOENT`), the
 * `stack`, the `syscall` and the `path`. `call` is the function of Node that started the
 * program: `spawn` or `spawnSync`. Another error does not change.
 */
export function nameStartError(error: StartError, command: string, file: string, call: "spawn" | "spawnSync" = "spawn"): void {
  if (file === command) return;
  const fileCall = `${call} ${file}`;
  const commandCall = `${call} ${command}`;
  if (error.syscall !== fileCall) return;
  error.syscall = commandCall;
  if (error.path === file) error.path = command;
  if (error.message.startsWith(fileCall)) error.message = commandCall + error.message.slice(fileCall.length);
  if (error.stack !== undefined) error.stack = error.stack.replace(fileCall, () => commandCall);
}

/** This function tells if a folder is at `path`. It throws each error that does not tell it, for example EACCES. */
function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch (error) {
    // The option `throwIfNoEntry` of the early releases of Node 22 does not cover ENOTDIR
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ENOENT" || code === "ENOTDIR") return false;
    throw error;
  }
}

/**
 * The operating system gives ENOENT for a missing program and also for a missing working folder. When the working folder
 * `cwd` does not exist, this function changes the start error to tell that, with the code `NO_FOLDER_CODE`. The field `path`
 * has the folder, and the message does not: a message goes into spans and log records. Node ignores an empty `cwd`.
 */
export function nameFolderError(error: StartError & { code?: unknown }, cwd: string | URL | undefined): void {
  if (cwd === undefined || cwd === "" || (error.code !== "ENOENT" && error.code !== "ENOTDIR")) return;
  let folder: string;
  try {
    folder = typeof cwd === "string" ? cwd : fileURLToPath(cwd);
    if (isFolder(folder)) return;
  } catch {
    // The system does not tell about the folder, so the error stays as it is
    return;
  }
  const message = "The working folder does not exist, or it is no folder";
  if (error.stack !== undefined) error.stack = error.stack.replace(error.message, () => message);
  error.message = message;
  error.code = NO_FOLDER_CODE;
  error.path = folder;
}

/**
 * This function changes each start error of `child` to name the cause: `command` in the place of `file`
 * (`nameStartError`), or the working folder `cwd` that does not exist (`nameFolderError`). The change comes before each
 * listener of `error`, and a child with no listener still throws the error, as Node does.
 */
export function nameStartErrors(child: NodeJS.EventEmitter, command: string, file: string, cwd?: string | URL): void {
  child.prependListener(errorMonitor, (error: StartError) => {
    nameStartError(error, command, file);
    nameFolderError(error, cwd);
  });
}

/** The file extensions of a program on Windows, when the environment has no `PATHEXT`. */
const WINDOWS_EXTENSIONS = ".COM;.EXE;.BAT;.CMD";

/** The options of `whichProgram`. Each one has a default from the host. */
export interface WhichOptions {
  /** The environment (default: `process.env`). */
  env?: Readonly<Record<string, string | undefined>> | undefined;
  /** The operating system (default: `process.platform`). */
  platform?: NodeJS.Platform | undefined;
  /** The function that tells if a path is a program (default: `isProgram`). */
  isProgram?: ((path: string) => boolean) | undefined;
}

/**
 * This function gives the path of a command, or `undefined`. It starts no program. A name with no folder gives the first
 * match in the folders of `PATH`. A command with a folder part gives itself when it is a program. On Windows, the function
 * also tries each extension of `PATHEXT`, as `where` does.
 */
export function whichProgram(command: string, options: WhichOptions = {}): string | undefined {
  const { env = process.env, platform = process.platform, isProgram: test = isProgram } = options;
  if (command === "") return undefined;
  const windows = platform === "win32";
  const extensions = windows ? (env["PATHEXT"] ?? WINDOWS_EXTENSIONS).split(";").filter((extension) => extension.startsWith(".")) : [];
  const names = [command, ...extensions.map((extension) => `${command}${extension.toLowerCase()}`)];
  if (windows ? hasFolder(command) : command.includes("/")) return names.find((name) => test(name));
  const { join } = windows ? win32 : posix;
  for (const folder of pathFolders(env, platform)) {
    const found = names.map((name) => join(folder, name)).find((path) => test(path));
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * The path of a program of the system folder of Windows, for example `taskkill.exe`. The folder
 * comes from `SystemRoot`, then `windir`, then `C:\Windows`. A value that is not fully qualified
 * is not used.
 */
export function systemProgram(name: string, env: Readonly<Record<string, string | undefined>> = process.env): string {
  const root = [env["SystemRoot"], env["windir"]].find((value): value is string => value !== undefined && fullyQualified(value));
  return win32.join(root ?? "C:\\Windows", "System32", name);
}
