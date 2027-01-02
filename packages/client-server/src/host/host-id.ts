/**
 * The id of the host for the procedure `_discovery.announce`.
 *
 * Two hosts can serve one registry, so the registry of a call does not tell its host. The interceptor of each host does: it keeps
 * the id for the time of the call, by the number of the invocation.
 */

import type { Interceptor, ProcedureContext } from "@procedures/client";
import { randomUUID } from "node:crypto";

/** This function gives a new random id of a peer. Each peer gets a different id. */
export function newPeerId(): string {
  return `peer-${randomUUID()}`;
}

/** The ids of the hosts, by the number of each announce that runs at this time. */
const running = new Map<number, string>();

/** This function gives the interceptor that tells an announce the id of its host. Each other call goes through it unchanged. */
export function announceInterceptor(hostId: string): Interceptor {
  return async (invocation, next) => {
    const [group, name] = invocation.path;
    if (group !== "_discovery" || name !== "announce") return next();
    running.set(invocation.id, hostId);
    try {
      return await next();
    } finally {
      running.delete(invocation.id);
    }
  };
}

/** The id for a call with no host, for example a call in the process. It is the same for each call of this process. */
let processId: string | undefined;

/** This function gives the id of the host that serves the call, or the id of this process for a call with no host. */
export function hostIdOf(ctx: ProcedureContext | undefined): string {
  const id = ctx?.invocation === undefined ? undefined : running.get(ctx.invocation.id);
  return id ?? (processId ??= newPeerId());
}
