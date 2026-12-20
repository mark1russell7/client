/**
 * Importing this file registers the procedures of @procedures/strategy-search in the global registry:
 * `import "@procedures/strategy-search/register"`. The package root registers nothing.
 */

import { registerStrategySearchProcedures } from "./module.js";

export * from "./module.js";

registerStrategySearchProcedures();
