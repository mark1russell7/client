/**
 * Importing this file registers the procedures of @procedures/vex-domains in the global registry:
 * `import "@procedures/vex-domains/register"`. The package root registers nothing.
 */

import { registerVexDomainsProcedures } from "./module.js";

export * from "./module.js";

registerVexDomainsProcedures();
