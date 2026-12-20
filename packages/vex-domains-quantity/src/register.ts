/**
 * Importing this file registers the procedures of @procedures/vex-domains-quantity in the global registry:
 * `import "@procedures/vex-domains-quantity/register"`. The package root registers nothing.
 */

import { registerVexDomainsQuantityProcedures } from "./module.js";

export * from "./module.js";

registerVexDomainsQuantityProcedures();
