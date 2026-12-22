/**
 * Importing this file registers the procedures of @procedures/ireko in the global registry:
 * `import "@procedures/ireko/register"`. The package root registers nothing.
 */

import { registerIrekoProcedures } from "./module.js";

export * from "./module.js";

registerIrekoProcedures();
