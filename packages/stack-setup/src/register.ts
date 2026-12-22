/**
 * Importing this file registers the procedures of @procedures/stack-setup in the global registry:
 * `import "@procedures/stack-setup/register"`. The package root registers nothing.
 */

import { registerStackSetupProcedures } from "./module.js";

export * from "./module.js";

registerStackSetupProcedures();
