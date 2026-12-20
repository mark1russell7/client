/**
 * Importing this file registers the procedures of @procedures/market in the global registry:
 * `import "@procedures/market/register"`. The package root registers nothing.
 */

import { registerMarketProcedures } from "./module.js";

export * from "./module.js";

registerMarketProcedures();
