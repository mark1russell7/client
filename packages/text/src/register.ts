/**
 * Importing this file registers the procedures of @procedures/text in the global registry:
 * `import "@procedures/text/register"`. The package root registers nothing.
 */

import { registerTextProcedures } from "./module.js";

export * from "./module.js";

registerTextProcedures();
