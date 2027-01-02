/**
 * Client-FS - Filesystem operations as RPC procedures
 *
 * Provides fs.read, fs.write, fs.exists, and other filesystem procedures.
 *
 * @example
 * ```typescript
 * import { createRegistry, invokePath } from "@procedures/client";
 * import { fsModule } from "@procedures/fs";
 *
 * const registry = createRegistry(fsModule);
 * await invokePath(["fs", "write"], { path: "./out.txt", content: "hello" }, { registry });
 * ```
 */

export * from "./procedures/fs.js";
export * from "./module.js";
// The context that each procedure function takes for its stop
export type { StopContext } from "./stop.js";
// The root that confines each path (roadmap R33)
export { OUTSIDE_ROOT, isInside, isOutsideRoot } from "./root.js";
// The file helpers: atomic write, NDJSON tail heal, keyed lock, serialized edit (roadmap O51)
export * from "./files/index.js";
