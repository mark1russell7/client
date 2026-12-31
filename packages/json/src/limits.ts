/**
 * The most steps of one call, for each function that has a limit of work. This file imports nothing,
 * so the module of the procedures reads the numbers and does not load the `yaml` package.
 *
 * Each number holds the time of a call under one second. `limits.test.ts` and `schema.test.ts` examine
 * the time at these numbers in CI, and `growth.test.ts` examines the growth of the time.
 */

/** The most steps of one schema check by default. A step is one schema on one part of the value. */
export const DEFAULT_CHECK_STEPS = 3_000_000;

/** The most steps of one patch by default. */
export const DEFAULT_PATCH_STEPS = 1_000_000;

/** The most steps of one path query by default. */
export const DEFAULT_QUERY_STEPS = 5_000_000;

/**
 * The most levels of arrays and objects that the YAML parse and the YAML writer take. The `yaml`
 * package calls itself for each level. With the default stack of Node.js it reads 766 levels, and it
 * writes 596 levels.
 */
export const MAX_YAML_DEPTH = 500;

/** The most steps of the aliases of one YAML text by default. */
export const DEFAULT_YAML_STEPS = 1_000_000;
