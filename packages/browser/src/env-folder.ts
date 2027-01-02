import { posix, win32 } from "node:path";

/** The environment of a search. */
export type Env = Readonly<Record<string, string | undefined>>;

/**
 * This function gives the folder that an environment variable names. It gives `undefined` for a variable that is not set,
 * is empty or has a path that is not absolute. A join with such a value gives a folder under the working folder of the host.
 * The XDG rules also tell a program to ignore a relative path.
 */
export function envFolder(env: Env, name: string, platform: NodeJS.Platform): string | undefined {
  const value = env[name];
  return value !== undefined && (platform === "win32" ? win32 : posix).isAbsolute(value) ? value : undefined;
}
