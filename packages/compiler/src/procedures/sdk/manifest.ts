/**
 * The manifest that the procedures `sdk.openrpc` and `sdk.typescript` read.
 */

import { describeRegistry, InvocationError, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureContext, type ProcedureManifest } from "@procedures/client/browser";
import type { SdkInput } from "../../types.js";

/**
 * This function describes the registry of the caller, as `procedure.manifest` does. The manifest
 * has only the procedures that the host exposes, and only one namespace when the input names it.
 *
 * @throws InvocationError `NOT_FOUND` when the host exposes no procedure in the namespace
 */
export function manifestOf(input: SdkInput, ctx?: ProcedureContext): ProcedureManifest {
  const { namespace } = input;
  const registry = ctx?.registry ?? PROCEDURE_REGISTRY;
  const exposed = ctx?.expose ? { expose: ctx.expose } : {};
  if (namespace === undefined) return describeRegistry(registry, exposed);
  const manifest = describeRegistry(registry, { ...exposed, include: (procedure: AnyProcedure) => procedure.path[0] === namespace });
  if (manifest.procedures.length > 0) return manifest;
  const known = [...new Set(describeRegistry(registry, exposed).procedures.map(({ path }) => path[0]))].sort();
  throw new InvocationError("NOT_FOUND", `No procedure has the namespace ${namespace}. The namespaces are: ${known.join(", ")}`, [namespace]);
}
