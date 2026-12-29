/**
 * gh.account.login procedure
 *
 * The login of the user of the token of gh
 */

import type { ProcedureContext } from "@procedures/client";
import { readViewerLogin } from "../../../lists.js";
import type { GhAccountLoginInput, GhAccountLoginOutput } from "../../../types.js";
import { ghRequester, signalOf } from "../transport.js";

/** This function reads the login of the user of the token. The token of an installation of a GitHub App has no user, so it throws. */
export async function ghAccountLogin(input: GhAccountLoginInput, ctx: ProcedureContext): Promise<GhAccountLoginOutput> {
  const login = await readViewerLogin(ghRequester(input, ctx), signalOf(ctx));
  if (login === undefined) throw new Error("GitHub gave no login for the token");
  return { login };
}
