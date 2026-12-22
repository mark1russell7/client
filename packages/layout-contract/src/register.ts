/**
 * Importing this file registers the procedures of @procedures/layout-contract in the global registry:
 * `import "@procedures/layout-contract/register"`. The package root registers nothing.
 */

import { registerLayoutContractProcedures } from "./module.js";

export * from "./module.js";

registerLayoutContractProcedures();
