/**
 * An import of this file registers the procedures of @procedures/comments in the global registry:
 * `import "@procedures/comments/register"`. The package root registers nothing.
 */

import { registerCommentsProcedures } from "./module.js";

export * from "./module.js";

registerCommentsProcedures();
