/**
 * Importing this file registers the procedures of @procedures/packing in the global registry:
 * `import "@procedures/packing/register"`. The package root registers nothing.
 */

import { registerPackingProcedures } from "./module.js";

export * from "./module.js";

registerPackingProcedures();
