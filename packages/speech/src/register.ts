/**
 * Importing this file registers the procedures of @procedures/speech in the global registry:
 * `import "@procedures/speech/register"`. The package root registers nothing.
 */

import { registerSpeechProcedures } from "./module.js";

export * from "./module.js";

registerSpeechProcedures();
