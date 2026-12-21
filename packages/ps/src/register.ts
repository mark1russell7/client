/**
 * An import of this file registers the procedures of @procedures/ps in the global registry:
 * `import "@procedures/ps/register"`. The package root registers nothing.
 */

import { registerPsProcedures } from "./module.js";

export * from "./module.js";

registerPsProcedures();
