/**
 * The build options that set the bytes of the Web Workers. `vite.config.ts` and the size gate of the
 * workers (`scripts/worker-sizes.ts`) both read them, so the gate measures the script that the site ships.
 */

import type { ESBuildOptions, UserConfig } from "vite";

/**
 * The options of esbuild for each script of the site.
 *
 * Each browser of the default build target of Vite has public class fields. The value "es2020" of
 * that target makes esbuild replace each field with a helper call. The calls cost bytes, and the
 * workers have a small budget (`e2e/seo.spec.ts`).
 *
 * Each of these browsers also has optional chaining. Without "optional-chain", esbuild writes a longer
 * test for each `?.`, because Chrome and Edge before version 91 have a rare fault with it.
 */
export const SCRIPT_ESBUILD: ESBuildOptions = { supported: { "class-field": true, "optional-chain": true } };

/**
 * The options of Rollup for the workers. A read of a property has no effect in this code. So Rollup
 * drops a constant that nobody reads, also when its first value reads a property of another object.
 */
export const WORKER_ROLLUP: NonNullable<NonNullable<UserConfig["worker"]>["rollupOptions"]> = {
  treeshake: { propertyReadSideEffects: false },
};

/**
 * The format of the workers. Each one is a module, so a dynamic `import()` in it stays a script of its
 * own that loads at the first use. The default format has one script with all the code.
 */
export const WORKER_FORMAT = "es";
