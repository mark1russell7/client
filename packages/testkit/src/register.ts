/**
 * Importing this file registers the procedures of @procedures/testkit in the global registry:
 * `import "@procedures/testkit/register"`. The package root registers nothing.
 */

import { registerTestkitProcedures } from "./module.js";

export * from "./module.js";

registerTestkitProcedures();
