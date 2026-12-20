/**
 * An import of this file registers the procedures of @procedures/ffmpeg in the global registry:
 * `import "@procedures/ffmpeg/register"`. The package root registers nothing.
 */

import { registerFfmpegProcedures } from "./module.js";

export * from "./module.js";

registerFfmpegProcedures();
