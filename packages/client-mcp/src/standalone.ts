/**
 * The server of `procedures-mcp` in one file. The build puts the code of each package in it, also
 * `@procedures/client`. The bin starts it when `@procedures/client` is not installed next to this package.
 */

export { runLeanServer } from "./lean.js";
