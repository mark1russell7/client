/**
 * Importing this file registers the procedures of `@procedures/cli-kit` in the global registry:
 * `import "@procedures/cli-kit/register"`. The package root registers nothing.
 */

import { registerCliKitProcedures } from "./module.js";

export * from "./module.js";

registerCliKitProcedures();
