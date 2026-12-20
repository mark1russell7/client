/**
 * The argument lists of `etcdctl`, as pure functions with no process. A key and a value come after
 * `--`, so `etcdctl` cannot read one as an option.
 */

import * as z from "zod";

/** A key or a value: one argument, so it cannot have a NUL character */
export const TextSchema: z.ZodString = z
  .string()
  .max(32_000)
  .refine((value) => !value.includes("\0"), "a key or a value has no NUL character");

/** An endpoint: a host and a port, with an optional scheme */
export const EndpointSchema: z.ZodString = z
  .string()
  .max(512)
  .regex(/^(?:(?:https?|unixs?):\/\/)?[A-Za-z0-9[][A-Za-z0-9.:_[\]/-]*$/, "an endpoint is a host and a port, for example http://127.0.0.1:2379");

/** A lease id in the form of etcdctl: hexadecimal digits */
export const LeaseIdSchema: z.ZodString = z.string().regex(/^[0-9a-f]{1,16}$/, "a lease id has 1 to 16 hexadecimal digits");

/** This function gives the global options of each run with JSON output. */
export function globalArgs(endpoints: readonly string[] | undefined): string[] {
  return [...(endpoints === undefined ? [] : [`--endpoints=${endpoints.join(",")}`]), "--write-out=json"];
}

/** The options of a read of keys */
export interface GetOptions {
  prefix?: boolean | undefined;
  limit?: number | undefined;
  revision?: number | undefined;
}

export function getArgs(key: string, options: GetOptions = {}): string[] {
  return [
    "get",
    ...(options.prefix === true ? ["--prefix"] : []),
    ...(options.limit === undefined ? [] : [`--limit=${options.limit}`]),
    ...(options.revision === undefined ? [] : [`--rev=${options.revision}`]),
    "--",
    key,
  ];
}

export function putArgs(key: string, value: string, lease: string | undefined): string[] {
  return ["put", ...(lease === undefined ? [] : [`--lease=${lease}`]), "--", key, value];
}

export function deleteArgs(key: string, prefix: boolean): string[] {
  return ["del", ...(prefix ? ["--prefix"] : []), "--", key];
}
