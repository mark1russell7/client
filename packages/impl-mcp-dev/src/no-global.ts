/**
 * The refusal of a global change, as an interceptor of the dev-tools host.
 *
 * `pnpm.add` and `pnpm.remove` take `global: true`, which changes the global packages of the
 * computer and not the dependencies of a project. A rule that allows the tool `pnpm.add` for the
 * dependencies of one project allows this change too. The host refuses the call before the
 * procedure starts. The refusal holds at each depth, so a program of `client.chain` cannot reach
 * a global change either. The procedures keep the option for the CLI of a person.
 */

import { InvocationError, pathToKey, type Interceptor } from "@procedures/client";

/** The text of the refusal. It names the tool and tells what to do. */
export function globalRefusalMessage(key: string): string {
  return `The dev-tools server refuses ${key} with global: true. A global change affects each project on the computer. Call it with no global option, from the folder of the project, or run pnpm in a shell.`;
}

/**
 * This function tells if a call asks for a global change: the procedure is in the namespace
 * `pnpm`, and its input is an object with `global: true`.
 */
export function isPnpmGlobalCall(key: string, input: unknown): boolean {
  if (!key.startsWith("pnpm.")) return false;
  return typeof input === "object" && input !== null && (input as { global?: unknown }).global === true;
}

/**
 * This function gives an interceptor that refuses each call of a `pnpm` procedure with
 * `global: true`. The error has the code `FORBIDDEN`, and the call does not start. The server
 * records the error on the span of the call, with its code and its path, as for each refusal.
 */
export function noPnpmGlobalInterceptor(): Interceptor {
  return async (invocation, next) => {
    const key = pathToKey(invocation.path);
    if (!isPnpmGlobalCall(key, invocation.input)) return next();
    throw new InvocationError("FORBIDDEN", globalRefusalMessage(key), invocation.path);
  };
}
