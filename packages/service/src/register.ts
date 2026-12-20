/**
 * Importing this file registers the procedures of @procedures/service in the global registry:
 * `import "@procedures/service/register"`. The package root registers nothing.
 */

import { registerServiceProcedures } from "./module.js";

export * from "./module.js";

registerServiceProcedures();
