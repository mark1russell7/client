/**
 * Importing this file registers the procedures of @procedures/bench in the global registry:
 * `import "@procedures/bench/register"`. The package root registers nothing.
 */

import { registerBenchProcedures } from "./module.js";

export * from "./module.js";

registerBenchProcedures();
