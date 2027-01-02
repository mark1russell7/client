/** The order of the faces on a listener of a procedures host. */

import type { HostFace } from "./faces.js";

/** This function tells if a base path is under another one: `/rpc/read` is under `/rpc`, and each other path is under `/`. */
function isPathUnder(path: string, base: string): boolean {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return path !== base && path.length > prefix.length && path.startsWith(prefix);
}

/**
 * The order in which the faces of a listener get a request. A face comes after each face whose base
 * path is under its own base path. Each other face keeps its place in the options. Thus the face at
 * `/rpc` does not take the requests of a read-only face at `/rpc/read`, in each order of the options.
 */
export function mountOrder(faces: readonly HostFace[]): HostFace[] {
  const waiting = [...faces];
  const order: HostFace[] = [];
  while (waiting.length > 0) {
    const next = waiting.findIndex((face) => {
      const base = face.endpoint?.path;
      return base === undefined || !waiting.some((other) => other.endpoint !== undefined && isPathUnder(other.endpoint.path, base));
    });
    order.push(...waiting.splice(next, 1));
  }
  return order;
}
