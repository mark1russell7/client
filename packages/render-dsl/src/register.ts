/**
 * Importing this file registers the procedures of @procedures/render-dsl in the global registry:
 * `import "@procedures/render-dsl/register"`. The package root registers nothing.
 */

import { registerRenderDslProcedures } from "./module.js";

export * from "./module.js";

registerRenderDslProcedures();
