/**
 * An import of this file registers the procedures of @procedures/systemctl in the global registry:
 * `import "@procedures/systemctl/register"`. The package root registers nothing.
 */

import { registerSystemctlProcedures } from "./module.js";

export * from "./module.js";

registerSystemctlProcedures();
