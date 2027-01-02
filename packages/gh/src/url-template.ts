/**
 * The template of a path of the GitHub API, for a span name and a metric attribute. Each word of a template is a word of the API or a
 * name in braces, so the count of the templates has a limit. This module has the routes as data, and it imports no other module.
 */

/** The words of the paths of the REST API that are no name of a user. A word that is not here is a name, and the template gives `{name}`. */
const WORDS: ReadonlySet<string> = new Set(
  `access access_tokens actions activity advisories alerts all analyses analysis annotations app approvals approve artifacts assets assignees
  attempts attestations audit-log autolinks automated-security-fixes billing blobs blocks branches branches-where-head budgets builds bypass-requests
  cache caches cancel check-runs check-suites classrooms clones code code-frequency code-scanning code-security codeowners codespaces
  collaborators comments commit_activity commits community compare configurations contents contributors dependabot dependency-graph
  deploy_keys deployment-branch-policies deployment_protection_rules deployments deliveries diffs disable discussions dismissals dispatches
  downloads email emails emojis enable enterprises environments errors events extended feeds files followers following force-cancel
  forks generate generate-jitconfig generate-notes gists git gitignore graphql groups health hook hooks hovercard identity immutable imports
  inputs installation installation_repositories installations interaction-limits invitations issue issue-types issues jobs keys
  labels languages large_files latest license licenses locations lock logs manifest markdown marketplace_listing matching-refs members
  memberships merge merge-queue merge-upstream merged merges meta milestones network notifications oidc orgs organizations outputs
  outside_collaborators packages pages paths participation pending pending_deployments permission permissions ping plans popular
  private-vulnerability-reporting profile projects properties projectsV2 protection public public-key public_members public_emails pulls
  punch_card push_protection rate_limit raw reactions readme recovery-codes redeliveries ref referrers refs registration-token releases
  remove-token rename replies repos repositories repository requested_reviewers required_pull_request_reviews required_signatures
  required_status_checks requests rerequest rerun rerun-failed-jobs restrictions restore reviews root rule-suites rulesets rules runner-groups
  runners runs sarifs sbom schedule schema search secret-scanning secrets security security-advisories security-managers selected-actions
  settings social_accounts ssh_signing_keys starred stargazers stats status statuses sub_issue sub_issues subscribers subscription
  subscriptions suites suspended tags tarball teams templates threads timeline timing topics traffic transfer trees update-branch usage
  user users values variables verifiable-password-authentication versions views vulnerability-alerts watchers workflow workflows workflow-runs
  workspaces zen zipball`.split(/\s+/),
);

/** The name in braces that comes after a word of a path. */
const NAME_AFTER: ReadonlyMap<string, string> = new Map([
  ["orgs", "{org}"],
  ["organizations", "{org}"],
  ["enterprises", "{enterprise}"],
  ["users", "{username}"],
  ["members", "{username}"],
  ["memberships", "{username}"],
  ["public_members", "{username}"],
  ["collaborators", "{username}"],
  ["outside_collaborators", "{username}"],
  ["assignees", "{assignee}"],
  ["teams", "{team_slug}"],
  ["branches", "{branch}"],
  ["tags", "{tag}"],
  ["commits", "{ref}"],
  ["statuses", "{ref}"],
  ["trees", "{tree_sha}"],
  ["workflows", "{workflow_id}"],
  ["environments", "{environment_name}"],
  ["secrets", "{secret_name}"],
  ["variables", "{name}"],
  ["labels", "{name}"],
  ["gists", "{gist_id}"],
  ["topics", "{name}"],
]);

/** The words of the API that are a route after a word of `NAME_AFTER`, and not a name. */
const WORD_AFTER: ReadonlySet<string> = new Set(["secrets/public-key", "tags/protection", "gists/public", "gists/starred", "commits/comments"]);

/** The words with a name that has slashes: the name is the rest of the path. */
const REST_AFTER: ReadonlyMap<string, string> = new Map([
  ["contents", "{path}"],
  ["readme", "{path}"],
  ["ref", "{ref}"],
  ["refs", "{ref}"],
  ["matching-refs", "{ref}"],
  ["compare", "{basehead}"],
  ["zipball", "{ref}"],
  ["tarball", "{ref}"],
]);

/** The words of a git ref are a route only after `git`. */
const GIT_REFS: ReadonlySet<string> = new Set(["ref", "refs", "matching-refs"]);

/** This function gives the template of one word of a path, from the templates of the words before it. */
function wordTemplate(word: string, before: readonly string[]): string {
  const last = before.at(-1) ?? "";
  if (before[0] === "repos" && before.length === 1) return "{owner}";
  if (before[0] === "repos" && before.length === 2) return "{repo}";
  if (/^[0-9a-f]{40}$/i.test(word)) return "{sha}";
  // A commit can also be a short SHA or a SHA-256. Only the place after "commits" tells it from a name.
  if (last === "commits" && /^[0-9a-f]{7,64}$/i.test(word)) return "{sha}";
  if (word.includes("...")) return "{basehead}";
  if (/^\d+$/.test(word)) return "{number}";
  const name = WORD_AFTER.has(`${last}/${word}`) ? undefined : NAME_AFTER.get(last);
  return name ?? (WORDS.has(word) ? word : "{name}");
}

/**
 * This function gives the low-cardinality template of a path of the GitHub API: no commit, no number and no free name. The path can
 * be a whole URL. A word that the routes of this module do not have gives `{name}`.
 */
export function urlTemplate(path: string): string {
  const [clean = ""] = path.split("?");
  const words = clean.replace(/^https?:\/\/[^/]+(?:\/api\/v3(?=\/))?/i, "").replace(/^\/+/, "").split("/");
  const out: string[] = [];
  for (const word of words) {
    const last = out.at(-1) ?? "";
    const rest = word === "" || (GIT_REFS.has(last) && out.at(-2) !== "git") ? undefined : REST_AFTER.get(last);
    if (rest !== undefined) {
      out.push(rest);
      break;
    }
    out.push(word === "" ? "" : wordTemplate(word, out));
  }
  return `/${out.join("/")}`;
}
