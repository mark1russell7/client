/**
 * Importing this file registers the procedures of @procedures/typeset in the global registry:
 * `import "@procedures/typeset/register"`. The package root registers nothing.
 */

import { registerTypesetProcedures } from "./module.js";

export * from "./module.js";

registerTypesetProcedures();
