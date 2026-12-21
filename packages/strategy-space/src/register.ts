/**
 * Importing this file registers the procedures of @procedures/strategy-space in the global registry:
 * `import "@procedures/strategy-space/register"`. The package root registers nothing.
 */

import { registerStrategySpaceProcedures } from "./module.js";

export * from "./module.js";

registerStrategySpaceProcedures();
