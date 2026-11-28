/**
 * Importing this file registers the procedures of @procedures/media in the global registry:
 * `import "@procedures/media/register"`. The package root registers nothing.
 */

import { registerMediaProcedures } from "./module.js";

export * from "./module.js";

registerMediaProcedures();
