/**
 * Discovery Module
 *
 * This module has the procedure that gives the manifest of a peer. A connection calls it at its start.
 */

import {
  createProcedure,
  type Effects,
  type Procedure,
  type ProcedureContext,
  type ProcedureRegistry,
  type ProcedureRegistryLike,
  PROCEDURE_REGISTRY,
  REGISTRY_READ_EFFECTS,
  describeRegistry,
  type AnyProcedure,
  type ProcedureEntry,
  type ProcedurePath,
} from "@procedures/client";
import { schema } from "../schema.js";
import { hostIdOf } from "../host/host-id.js";
import type {
  ProcedureInfo,
  ProcedureAnnounceMessage,
} from "../types.js";

// =============================================================================
// Types
// =============================================================================

/** The input of `_discovery.announce`. */
export interface DiscoveryAnnounceInput {
  /** Optional peer ID of the connecting peer */
  peerId?: string;
}

// =============================================================================
// Discovery Procedure
// =============================================================================

const discoveryAnnounceInputSchema = schema<DiscoveryAnnounceInput>();
const discoveryAnnounceOutputSchema = schema<ProcedureAnnounceMessage>();

/**
 * Internal procedure for procedure discovery
 * Exposed at _discovery.announce
 */
export const discoveryAnnounceProcedure: Procedure<
  DiscoveryAnnounceInput,
  ProcedureAnnounceMessage,
  { description: string; internal: boolean; effects: Effects }
> = createProcedure()
  .path(["_discovery", "announce"])
  .input(discoveryAnnounceInputSchema)
  .output(discoveryAnnounceOutputSchema)
  .meta({
    description: "Exchange procedure manifests for discovery",
    internal: true,
    effects: REGISTRY_READ_EFFECTS,
  })
  .handler(async (_input: DiscoveryAnnounceInput, ctx?: ProcedureContext) => {
    // The one manifest of the core (roadmap R17): the procedures of the registry that serves this
    // call and that the host exposes, with their JSON Schemas, without the internal ones.
    // Before, the announce gave no schemas and listed the procedures that the host hides.
    const manifest = describeRegistry(ctx?.registry ?? PROCEDURE_REGISTRY, {
      ...(ctx?.expose ? { expose: ctx.expose } : {}),
      include: (proc: AnyProcedure) => !(proc.metadata as { internal?: boolean } | undefined)?.internal,
    });
    const procedureInfos: ProcedureInfo[] = manifest.procedures.map(infoOf);

    return {
      type: "procedure-announce" as const,
      peerId: hostIdOf(ctx),
      procedures: procedureInfos,
    };
  })
  .build();

// =============================================================================
// Utility Functions
// =============================================================================

/** The options of `getProcedureInfos`. */
export interface ProcedureInfosOptions {
  /** True: each procedure has the JSON Schemas of its input and its output, as `generateTypeScript` needs them. The default is false. */
  schemas?: boolean | undefined;
}

/**
 * This function gives the procedures of a registry. The default is the global registry.
 */
export function getProcedureInfos(
  registry: ProcedureRegistryLike = PROCEDURE_REGISTRY,
  expose?: (path: ProcedurePath) => boolean,
  options: ProcedureInfosOptions = {}
): ProcedureInfo[] {
  // The one manifest of the core (roadmap R17)
  return describeRegistry(registry, { schemas: options.schemas === true, ...(expose ? { expose } : {}) }).procedures.map(infoOf);
}

/** The ProcedureInfo of a manifest entry: the form that the peers exchange. */
export function infoOf(entry: ProcedureEntry): ProcedureInfo {
  const info: ProcedureInfo = { path: [...entry.path] };
  if (entry.description !== undefined) info.description = entry.description;
  if (entry.input) info.inputSchema = entry.input;
  if (entry.output) info.outputSchema = entry.output;
  return info;
}

/**
 * Watch for procedure changes in a registry (default: the global registry)
 */
export function watchProcedures(
  callback: (event: "register" | "unregister", info: ProcedureInfo) => void,
  registry: ProcedureRegistry = PROCEDURE_REGISTRY
): () => void {
  const createHandler = (eventType: "register" | "unregister") => {
    return (proc: { path: string[]; metadata?: { description?: string } }) => {
      const info: ProcedureInfo = {
        path: proc.path,
      };
      if (proc.metadata?.description !== undefined) {
        info.description = proc.metadata.description;
      }
      callback(eventType, info);
    };
  };

  const registerHandler = createHandler("register");
  const unregisterHandler = createHandler("unregister");

  registry.on("register", registerHandler);
  registry.on("unregister", unregisterHandler);

  return () => {
    registry.off("register", registerHandler);
    registry.off("unregister", unregisterHandler);
  };
}
