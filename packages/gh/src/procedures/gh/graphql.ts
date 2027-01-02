/**
 * The one send of the GraphQL API for the procedures of this package, through `gh api graphql`. A query starts again after a fault of
 * GitHub that can pass.
 */

import { isRecord, textOf } from "@mark1russell7/optional/read";
import type { ProcedureContext } from "@procedures/client";
import { parseJsonDocument } from "@procedures/shell/cli";
import { RETRY_DEFAULTS } from "../../retry.js";
import type { GhCommonInput } from "../../types.js";
import { fieldArgs, GhError, runGhTries } from "./shared.js";

/** The variables of a query. */
type Variables = Readonly<Record<string, string | number | boolean | null>>;

/** This function tells if an output is a GraphQL answer with data. gh ends with the code 1 when such an answer also has an error. */
const hasData = (stdout: string): boolean => {
  const body = parseJsonDocument(stdout);
  return isRecord(body) && isRecord(body["data"]);
};

/**
 * This function sends a GraphQL query with `gh api graphql` and gives the parsed body, with `data` and `errors`. It also gives an answer
 * with a part of the data, so a caller sees each object that GitHub does not find. An answer with no data throws the GhError of gh.
 */
export async function ghGraphqlBody(query: string, common: GhCommonInput, ctx: ProcedureContext, variables: Variables = {}): Promise<Readonly<Record<string, unknown>>> {
  const args = ["api", "graphql", "--method", "POST", ...fieldArgs({ query, ...variables })];
  const output = await runGhTries(args, RETRY_DEFAULTS.tries, { cwd: common.cwd, timeoutMs: common.timeoutMs }, ctx, undefined, hasData);
  const body = parseJsonDocument(output);
  if (!isRecord(body)) throw new GhError("GitHub gave no GraphQL answer", 1, "");
  return body;
}

/** This function gives the field `data` of a GraphQL answer. An answer with no `data`, or with a part of it, is an error. */
export async function ghGraphqlData(query: string, common: GhCommonInput, ctx: ProcedureContext, variables: Variables = {}): Promise<Readonly<Record<string, unknown>>> {
  const { data, errors } = await ghGraphqlBody(query, common, ctx, variables);
  if (Array.isArray(errors) && errors.length > 0) throw new GhError(`GitHub gave an error for the GraphQL query: ${textOf(errors[0], "message") ?? textOf(errors[0], "type") ?? "no message"}`, 1, "");
  if (!isRecord(data)) throw new GhError("GitHub gave no data for the GraphQL query", 1, "");
  return data;
}
