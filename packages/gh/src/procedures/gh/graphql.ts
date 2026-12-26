/**
 * The call of the GraphQL API for the procedures that read with a query
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ProcedureContext } from "@procedures/client";
import type { GhCommonInput } from "../../types.js";
import { ghApi } from "./api.js";

/** This function sends a GraphQL query with `gh api graphql` and gives the parsed body, with `data` and `errors`. */
export async function ghGraphqlBody(query: string, common: GhCommonInput, ctx: ProcedureContext): Promise<Readonly<Record<string, unknown>>> {
  const { data } = await ghApi({ cwd: common.cwd, timeoutMs: common.timeoutMs, endpoint: "graphql", method: "POST", fields: { query } }, ctx);
  if (!isRecord(data)) throw new Error("GitHub gave no GraphQL answer");
  return data;
}

/** This function gives the field `data` of a GraphQL answer. An answer with no `data` is an error. */
export async function ghGraphqlData(query: string, common: GhCommonInput, ctx: ProcedureContext): Promise<Readonly<Record<string, unknown>>> {
  const { data } = await ghGraphqlBody(query, common, ctx);
  if (!isRecord(data)) throw new Error("GitHub gave no data for the GraphQL query");
  return data;
}
