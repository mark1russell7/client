/**
 * The defaults of the inputs. The schemas of the procedures and the exported functions use the same
 * records, so a call of a function and a call of its procedure do the same work.
 */

export const READ_DEFAULTS = { encoding: "utf8" } as const;
export const WRITE_DEFAULTS = { encoding: "utf8", mode: "write" } as const;
export const MKDIR_DEFAULTS = { recursive: true } as const;
export const RM_DEFAULTS = { recursive: false, force: false } as const;
export const READDIR_DEFAULTS = { recursive: false, includeStats: false } as const;
export const COPY_DEFAULTS = { recursive: true, overwrite: false } as const;
export const MOVE_DEFAULTS = { overwrite: false } as const;
export const GLOB_DEFAULTS = { absolute: false, dot: false } as const;

/** An input whose fields `K` have a default. */
type Given<T, K extends keyof T> = Omit<T, K> & { [P in K]?: T[P] | undefined };

/** This function gives the full input of a call. A field with the value `undefined` has its default, as in the schema. */
export function withDefaults<T extends object, K extends keyof T>(defaults: Pick<T, K>, input: Given<T, K>): T {
  const given = Object.entries(input).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(given) } as T;
}
