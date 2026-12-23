/**
 * Importing this file registers the procedures of @procedures/market-sources in the global registry:
 * `import "@procedures/market-sources/register"`. The package root registers nothing.
 */

import { registerMarketSourcesProcedures } from "./module.js";

export * from "./module.js";

registerMarketSourcesProcedures();
