/**
 * Importing this file registers the procedures of @procedures/vex in the global registry:
 * `import "@procedures/vex/register"`. The package root registers nothing.
 */

import { registerVexProcedures } from "./module.js";

export * from "./module.js";

registerVexProcedures();
