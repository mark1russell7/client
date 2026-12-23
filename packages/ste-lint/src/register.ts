/**
 * Importing this file registers the procedures of @procedures/ste-lint in the global registry:
 * `import "@procedures/ste-lint/register"`. The package root registers nothing.
 */

import { registerSteLintProcedures } from "./module.js";

export * from "./module.js";

registerSteLintProcedures();
