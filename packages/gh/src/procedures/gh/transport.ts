/**
 * The two transports of the readers of this package through `gh api`: a request of the REST API, and a GraphQL request. A read starts
 * again after a fault of GitHub that can pass.
 */

import type { ProcedureContext } from "@procedures/client";
import type { RestRequester } from "../../lists.js";
import { RETRY_DEFAULTS } from "../../retry.js";
import type { GraphqlSend } from "../../rollup.js";
import type { GhCommonInput } from "../../types.js";
import { ghApi } from "./api.js";

/** This function gives the requests of a reader of lists through `gh api`. A failed command throws its GhError, so each answer has the status 200. */
export function ghRequester(input: GhCommonInput, ctx: ProcedureContext): RestRequester {
  return {
    request: async ({ method, path, query }) => {
      const { data } = await ghApi({ ...input, endpoint: path, method, fields: { ...query }, tries: RETRY_DEFAULTS.tries }, ctx);
      return { status: 200, body: data, cached: false };
    },
  };
}

/** This function gives the send of a GraphQL query through `gh api graphql`. */
export function ghGraphqlSend(input: GhCommonInput, ctx: ProcedureContext): GraphqlSend {
  return async ({ query, variables }) =>
    (await ghApi({ cwd: input.cwd, timeoutMs: input.timeoutMs, endpoint: "graphql", method: "POST", fields: { query, ...variables }, tries: RETRY_DEFAULTS.tries }, ctx)).data;
}

/** This function gives the signal of a call, or a signal that never stops. */
export function signalOf(ctx: ProcedureContext): AbortSignal {
  return ctx.signal ?? new AbortController().signal;
}
