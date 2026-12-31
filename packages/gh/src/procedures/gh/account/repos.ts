/**
 * gh.account.repos procedure
 *
 * The repositories of an account, from all the pages of the list
 */

import type { ProcedureContext } from "@procedures/client";
import { readAccountRepositories, type RepositoryOwner } from "../../../lists.js";
import type { GhAccountReposInput, GhAccountReposOutput } from "../../../types.js";
import { ghRequester, signalOf } from "../transport.js";

/** This function gives the owner of an input. An input with no login is the user of the token. */
function ownerOf({ organization, user }: GhAccountReposInput): RepositoryOwner {
  if (organization !== undefined && user !== undefined) throw new Error("Give an organization or a user, not the two");
  if (organization !== undefined) return { kind: "organization", login: organization };
  return user === undefined ? { kind: "viewer" } : { kind: "user", login: user };
}

/** This function reads the repositories of an account. It throws when it cannot read the whole list: a part of the list is no answer. */
export async function ghAccountRepos(input: GhAccountReposInput, ctx: ProcedureContext): Promise<GhAccountReposOutput> {
  const { mostPages, visibility } = input;
  const repositories = await readAccountRepositories(ghRequester(input, ctx), ownerOf(input), { visibility, mostPages }, signalOf(ctx));
  if (repositories === undefined) throw new Error("GitHub gave no whole list of the repositories. Raise mostPages for a long list");
  return { repositories: repositories.map((repository) => ({ ...repository })), total: repositories.length };
}
