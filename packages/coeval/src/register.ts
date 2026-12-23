/**
 * Importing this file registers the procedures of @procedures/coeval in the global registry:
 * `import "@procedures/coeval/register"`. The package root registers nothing.
 */

import { registerCoevalProcedures } from "./module.js";

export * from "./module.js";

registerCoevalProcedures();
