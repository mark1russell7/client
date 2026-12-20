/**
 * Importing this file registers the procedures of @procedures/chaos in the global registry:
 * `import "@procedures/chaos/register"`. The package root registers nothing.
 */

import { registerChaosProcedures } from "./module.js";

export * from "./module.js";

registerChaosProcedures();
