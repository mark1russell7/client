/**
 * The time zone of a gh child process.
 *
 * On Windows, gh starts `tzutil` two times to find the local time zone when `TZ` is not set. Thus each start of gh
 * starts 3 processes. With `TZ`, gh starts only itself. On the other systems, gh reads the time zone with no process.
 */

/** The environment of a process: the type of `process.env`. */
export type ChildEnv = Record<string, string | undefined>;

/** This function tells if the environment sets `TZ`. On Windows, the names of the variables have no case. */
function setsTimeZone(env: Readonly<ChildEnv>, platform: string): boolean {
  for (const [name, value] of Object.entries(env)) {
    if ((platform === "win32" ? name.toUpperCase() : name) === "TZ" && value !== undefined && value !== "") return true;
  }
  return false;
}

/**
 * This function gives the variables to add to the environment of gh. On Windows with no `TZ`, it gives `TZ` with the value
 * `UTC`. In each other case, it gives no variable, and a time zone that the caller sets stays.
 */
export function ghTimeZoneEnv(env: Readonly<ChildEnv> = process.env, platform: string = process.platform): Record<string, string> {
  return platform === "win32" && !setsTimeZone(env, platform) ? { TZ: "UTC" } : {};
}

/**
 * This function gives the full environment of a gh child process: `env` with the variables of `ghTimeZoneEnv`. On Windows,
 * it removes an empty `TZ` of each case first, so the child gets one `TZ`.
 */
export function ghChildEnv(env: Readonly<ChildEnv> = process.env, platform: string = process.platform): ChildEnv {
  const zone = ghTimeZoneEnv(env, platform);
  if (zone["TZ"] === undefined) return { ...env };
  const child: ChildEnv = {};
  for (const [name, value] of Object.entries(env)) if (name.toUpperCase() !== "TZ") child[name] = value;
  return { ...child, ...zone };
}
