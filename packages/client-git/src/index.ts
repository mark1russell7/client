/**
 * Client-Git - Git operations as RPC procedures
 *
 * This entry exports the handlers, the schemas and the types of git.status, git.add, git.commit, git.push and the other
 * git procedures. It registers nothing: the `./register` entry registers the procedures.
 *
 * @example
 * ```typescript
 * import "@procedures/git/register";
 *
 * // Use via client.call
 * await client.call(["git", "status"], { cwd: "./repo" });
 * await client.call(["git", "add"], { paths: ["file.ts"], cwd: "./repo" });
 * await client.call(["git", "commit"], { message: "feat: add feature" });
 * ```
 */

export * from "./procedures/git.js";
export { git, gitTry, GitError, type GitContext, type GitRunOptions, type GitTryResult } from "./procedures/git/run.js";
export { parsePorcelainV1, classifyStatus, type GitPorcelainEntry } from "./procedures/git/porcelain.js";
export { formatCredential, parseCredentialRequest, GitCredentialError, type GitCredential } from "./procedures/git/credential.js";
export { parseNumstat } from "./procedures/git/diff.js";
export { parseNameStatus, nameStatusArgs } from "./procedures/git/nameStatus.js";
export { gitDirsOf, onRemote, readHead, readRefs, readWorktrees, type GitDirs, type GitHeadInfo } from "./procedures/git/files.js";
export * from "./module.js";
