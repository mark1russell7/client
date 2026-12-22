/**
 * Importing this file registers the procedures of @procedures/crawler in the global registry:
 * `import "@procedures/crawler/register"`. The package root registers nothing.
 */

import { registerCrawlerProcedures } from "./module.js";

export * from "./module.js";

registerCrawlerProcedures();
