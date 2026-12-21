/**
 * Importing this file registers the procedures of the pnpm-only bundle, and of the modules that it
 * requires, in the global registry: `import "@procedures/bundle-mcp/pnpm/register"`. The `./pnpm`
 * and `./pnpm/module` entries register nothing.
 */

import { registerBundlePnpmProcedures } from "./module.js";

export * from "./module.js";

registerBundlePnpmProcedures();
