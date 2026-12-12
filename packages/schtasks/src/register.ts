/**
 * An import of this file registers the procedures of @procedures/schtasks in the global registry:
 * `import "@procedures/schtasks/register"`. The package root registers nothing.
 */

import { registerSchtasksProcedures } from "./module.js";

export * from "./module.js";

registerSchtasksProcedures();
