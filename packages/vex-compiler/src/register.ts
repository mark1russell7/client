/**
 * Importing this file registers the procedures of @procedures/vex-compiler in the global registry:
 * `import "@procedures/vex-compiler/register"`. The package root registers nothing.
 */

import { registerVexCompilerProcedures } from "./module.js";

export * from "./module.js";

registerVexCompilerProcedures();
