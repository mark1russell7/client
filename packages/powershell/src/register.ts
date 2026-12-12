/**
 * An import of this file registers the procedures of @procedures/powershell in the global registry:
 * `import "@procedures/powershell/register"`. The package root registers nothing.
 */

import { registerPowershellProcedures } from "./module.js";

export * from "./module.js";

registerPowershellProcedures();
