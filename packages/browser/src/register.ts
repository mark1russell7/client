/**
 * An import of this file registers the procedures of @procedures/browser in the global registry:
 * `import "@procedures/browser/register"`. The package root registers nothing.
 */

import { registerBrowserProcedures } from "./module.js";

export * from "./module.js";

registerBrowserProcedures();
