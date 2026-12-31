/** The key of the path of a procedure, joined one time. */
import { pathToKey, type ProcedurePath } from "./types.js";

const KEYS = new WeakMap<ProcedurePath, string>();

/**
 * This function gives `pathToKey(path)` for the path of a registered procedure. The path is one constant array for all the
 * calls of the procedure, thus the join occurs one time. A path that comes from a request is a new array: use `pathToKey`.
 */
export function keyOfProcedurePath(path: ProcedurePath): string {
  let key = KEYS.get(path);
  if (key === undefined) KEYS.set(path, (key = pathToKey(path)));
  return key;
}
