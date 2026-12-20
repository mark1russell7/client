/**
 * Importing this file registers the procedures of @procedures/proxy in the global registry:
 * `import "@procedures/proxy/register"`. The package root registers nothing.
 */

import { registerProxyProcedures } from "./module.js";

export * from "./module.js";

registerProxyProcedures();
