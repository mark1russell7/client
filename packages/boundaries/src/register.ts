/**
 * Importing this file registers the procedures of @procedures/boundaries in the global registry:
 * `import "@procedures/boundaries/register"`. The package root registers nothing.
 */

import { registerBoundariesProcedures } from "./module.js";

export * from "./module.js";

registerBoundariesProcedures();
