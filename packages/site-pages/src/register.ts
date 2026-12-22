/**
 * Importing this file registers the procedures of @procedures/site-pages in the global registry:
 * `import "@procedures/site-pages/register"`. The package root registers nothing.
 */

import { registerSitePagesProcedures } from "./module.js";

export * from "./module.js";

registerSitePagesProcedures();
