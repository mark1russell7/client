/**
 * The host of a `program.*` procedure: the registry, the expose rule and the capability of the caller.
 */

import { PROCEDURE_REGISTRY, type Capability, type ProcedureContext, type ProcedurePath } from "@procedures/client/browser";
import type { RegistryLike } from "../../facts.js";

/** The options of the check that come from the host. */
export interface HostOptions {
  readonly registry: RegistryLike;
  readonly expose: ((path: ProcedurePath) => boolean) | undefined;
  readonly capability: Capability<unknown> | undefined;
}

/**
 * This function gives the host of a call. With an expose rule, the registry has only the exposed procedures. So the
 * answer for a hidden path is the same as for a path that does not exist, as `procedure.get` gives it.
 */
export function hostOf(ctx: ProcedureContext | undefined): HostOptions {
  const registry: RegistryLike = ctx?.registry ?? PROCEDURE_REGISTRY;
  const expose = ctx?.expose;
  if (!expose) return { registry, expose, capability: ctx?.capability };
  return {
    registry: {
      get: (path) => (expose(path) ? registry.get(path) : undefined),
      getAll: () => registry.getAll().filter((procedure) => expose(procedure.path)),
    },
    expose,
    capability: ctx?.capability,
  };
}
