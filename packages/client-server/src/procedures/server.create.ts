/**
 * Procedure: server.create
 * Creates a transport-agnostic peer that exposes procedures
 */

import { randomBytes } from "node:crypto";
import { createProcedure, type Effects, type ProcedurePath, type Procedure, type ProcedureContext, PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import { wrapSchema } from "../schema.js";
import { ServerCreateOutputSchema } from "../output-schemas.js";
import { serverCreateInputSchema } from "../input-schemas.js";
import type { ServerCreateInput, ServerCreateOutput } from "../types.js";
import { createPeer, type Peer } from "../peer/index.js";
import { exposeRule } from "../expose.js";

// Use pass-through schemas for simplicity (validation happens at Zod level if needed)
const serverCreateOutputSchema = wrapSchema<ServerCreateOutput>(ServerCreateOutputSchema);

// Active peers (module-level state for now, could be in context)
const activePeers = new Map<string, Peer>();

export const serverCreateProcedure: Procedure<
  ServerCreateInput,
  ServerCreateOutput,
  { description: string; effects: Effects }
> = createProcedure()
  .path(["server", "create"])
  .input(serverCreateInputSchema)
  .output(serverCreateOutputSchema)
  .meta({
    description: "Create a transport-agnostic peer that exposes procedures",
    // Each call starts a new peer that listens on its transports. It replaces nothing.
    effects: { reads: ["registry"], writes: ["network", "server"], destructive: false },
  })
  .handler(async (input: ServerCreateInput, ctx?: ProcedureContext) => {
    // The registry of the caller: a host with its own registry serves its own procedures
    const registry = ctx?.registry instanceof ProcedureRegistry ? ctx.registry : PROCEDURE_REGISTRY;

    // Generate unique server ID
    const serverId = `peer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const given = input.transports ?? [{ type: "http" as const, port: 3000 }];
    // A host that authenticates its callers does not open a port without a token: the peer gets a
    // new token, and the output gives it. A call in the process has no principal.
    const ports = given.filter((transport) => transport.type !== "local");
    const needsToken = ctx?.principal !== undefined && input.token === undefined && ports.length > 0 && ports.every((transport) => transport.token === undefined);
    const madeToken = needsToken ? randomBytes(32).toString("base64url") : undefined;
    const token = input.token ?? madeToken;

    // A server-wide token goes to each transport that has none of its own
    const transports = given.map((transport) =>
      transport.type === "local" || token === undefined || transport.token !== undefined
        ? transport
        : { ...transport, token }
    );
    const autoRegister = input.autoRegister ?? true;

    // The peer serves no procedure that the host of the caller hides: the two rules must pass
    const asked = input.expose ? exposeRule(input.expose) : undefined;
    const ofHost = ctx?.expose;
    const expose = asked && ofHost ? (path: ProcedurePath): boolean => ofHost(path) && asked(path) : (asked ?? ofHost);

    // Create peer with configured transports
    const peer = await createPeer({
      id: serverId,
      transports,
      autoRegister,
      registry,
      ...(expose ? { expose } : {}),
    });

    // Start the peer
    await peer.start();

    // Store for later reference
    activePeers.set(serverId, peer);

    // Get procedure count
    const procedureCount = autoRegister
      ? registry.getAll().filter((p) => p.handler && (!expose || expose(p.path))).length
      : 0;

    return {
      serverId,
      endpoints: peer.getEndpoints(),
      procedureCount,
      ...(madeToken !== undefined ? { token: madeToken } : {}),
    };
  })
  .build();

/**
 * Get an active peer by ID
 */
export function getPeer(serverId: string): Peer | undefined {
  return activePeers.get(serverId);
}

/**
 * Get all active peer IDs
 */
export function getActivePeerIds(): string[] {
  return Array.from(activePeers.keys());
}

export type { ServerCreateInput, ServerCreateOutput };
