/**
 * git.objects.read procedure
 *
 * Read many objects of the repository with one start of git: `HEAD:<path>`, a commit, or the id of a blob.
 */

import { objectNames, readObjects } from "../../../objects.js";
import { GitError, type GitContext } from "../run.js";
import type { GitObjectsReadInput, GitObjectsReadOutput } from "../../../types.js";

/**
 * Read many objects with one start of git
 */
export async function gitObjectsRead(input: GitObjectsReadInput, ctx: GitContext = {}): Promise<GitObjectsReadOutput> {
  const encoding = input.encoding ?? "utf8";
  // The reader drops such a name, and a caller of the procedure gets the reason
  const wrong = input.names.find((name) => name === "" || /[\r\n]/.test(name));
  if (wrong !== undefined) throw new Error(`git.objects.read: a name is not empty and has no line end: ${JSON.stringify(wrong)}`);
  const objects = await readObjects(input.names, { cwd: input.cwd, signal: ctx.signal });
  if (objects === null) throw new GitError(["cat-file", "--batch"], 1, "", "git gave no complete answer");
  return {
    objects: objectNames(input.names).map((name) => {
      const object = objects.get(name);
      if (object?.oid == null || object.body === null) return { name, found: false };
      return { name, found: true, type: object.type, hash: object.oid, size: object.body.length, content: object.body.toString(encoding) };
    }),
  };
}
