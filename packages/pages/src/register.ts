/**
 * An import of this file registers the procedures of @procedures/pages in the global registry:
 * `import "@procedures/pages/register"`. The package root registers nothing.
 */

import { registerPagesProcedures } from "./module.js";

export * from "./module.js";

registerPagesProcedures();
