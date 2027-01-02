/**
 * The effects of one API operation (`api-operation/1`), from its document only.
 *
 * The origin of the service is a literal of the document, and only the path is a term. Thus the
 * document proves which origin a call can reach, and the effect names it: `network:<origin>`. A host
 * can then permit one API and refuse each other origin.
 */

import { networkResource, type Effects } from "@procedures/client/browser";
import type { ApiMethod, ApiOperation } from "./api.js";

/** The methods whose second identical call changes nothing more (RFC 9110, section 9.2.2). */
const IDEMPOTENT: ReadonlySet<ApiMethod> = new Set<ApiMethod>(["PUT", "DELETE"]);

/**
 * This function gives the effects of a procedure that sends the request of an operation. A `GET`
 * reads the origin and changes nothing. Each other method also changes the origin. It says nothing
 * about `destructive`, so the default of a write applies: the call can delete or overwrite data.
 *
 * The request of `buildApiRequest` tells `fetch` to follow no redirect. A caller that sends the request in another way must
 * refuse a redirect to a different origin, because the declaration does not include it.
 */
export function apiOperationEffects(operation: Pick<ApiOperation, "service" | "request">): Effects {
  const origin = networkResource(operation.service.origin);
  const { method } = operation.request;
  if (method === "GET") return { reads: [origin], writes: [] };
  return { reads: [origin], writes: [origin], ...(IDEMPOTENT.has(method) ? { idempotent: true } : {}) };
}
