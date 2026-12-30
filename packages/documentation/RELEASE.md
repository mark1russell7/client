# Release

This document tells how the packages of the monorepo go to npm. The first release needs a one-time bootstrap. Each later release starts from GitHub Actions.

## The packages

- The npm scope of the packages is `@procedures`. The npm name can differ from the folder (the root README has the table). Until 2026-10-12 the scope was `@mark1russell7`. `scripts/lib/old-names.ts` maps each old name to its new name.
- Each package has a version of its own. Refer to "The version of each package".
- Some packages are held: no release publishes them. Refer to "The held packages".
- `site` and `documentation` are private. They are not published.
- The MCP server of `packages/impl-mcp-dev` is published as `@procedures/mcp-dev-tools`, with the bin `mcp-dev-tools`.
- Three packages use general packages from other repositories: `client-cue` uses `@mark1russell7/cue`, `client-splay` uses `@mark1russell7/splay`, and `client-sqlite` uses `@mark1russell7/docker-sqlite`.

## The version of each package

Up to 0.77.0, all packages had one version together. Each new MINOR version of one package then gave a new MINOR version to all of them. Since then, a package gets a new version only for its own changes, or for a new version of a package that it needs.

A **line** is the set of versions that one caret range takes. `^0.77.0` takes `0.77.0` and each later `0.77.x`, but not `0.78.0`. So a new MINOR version before 1.0.0 starts a new line, and an app gets it only when the app changes its range.

These rules give the next version of a package:

| The change | The package itself | Each package that needs it |
|---|---|---|
| A fix or a new feature | PATCH | No release: its range takes the new version |
| A break | MINOR | PATCH: only its range changes |
| A break that also changes the public API of a dependent | MINOR | MINOR for that dependent: name it in the changeset |
| A break of `@procedures/client` | MINOR | MINOR for each package that reaches the client |

**A break of a package that is not the client.** The author names two groups of packages in the changeset with the type `minor`: the package, and each package whose public API the break changes. An example is a package that exports a type of the changed package. Changesets gives a PATCH to the other dependents.

An app that also needs the broken package itself must raise its range of it. Until then, a PATCH of a dependent brings the new line, and the app has two copies of the broken package. The app still has one client, so its error classes are the same. A class of the broken package can be a part of the public API of a dependent. Name such a dependent with `minor`.

**A break of the client.** An app must have one copy of the client, because its error classes and its context have the identity of one copy. A dependent with a PATCH brings the new client into an app with old ranges, and then the app has two clients. So each package that reaches the client also starts a new line. Then an app keeps its old client until it raises all its ranges. The author names only the client. The command below adds the other packages.

```sh
pnpm release:plan       # Prints the next version of each package from the changesets
pnpm version:packages   # Adds the changesets of the rules, and then starts `changeset version`
```

Always make a version commit with `pnpm version:packages`. It adds three changesets that Changesets does not make:

1. After a break of the client, each package that reaches the client gets a new line.
2. The package `@procedures/mcp-server` has the code of other packages in its one-file build. So it gets a PATCH when one of them has a release.
3. The client gets a PATCH in each release. Its version is the name of the release, and it starts the publish.

`pnpm check:release-plan` runs in CI. It fails for a version commit that does not agree with the plan, and for a public package with a range other than `workspace:^`. It also holds these counts of new MINOR versions, from the changesets of three past releases:

| Release | One version together | A version for each package | Why |
|---|---|---|---|
| 0.75.0 | 124 | 2 | Two packages had a break |
| 0.76.0 | 124 | 124 | The client had a break. Without it, the breaks of the other packages give 16 |
| 0.77.0 | 124 | 1 | One package had a break, and 28 of the 81 public packages have a release |

`scripts/lib/release-plan.ts` has the rules. `scripts/release-plan.test.ts` starts the real `changeset version` on a small workspace, and `scripts/one-copy.test.ts` installs an app to show that it has one client.

## The package check

`node scripts/check-packages.ts` examines the packages as a user gets them from npm. Start `pnpm build` first. The script first checks the held packages. For each public package, the script does these steps:

1. It packs the package with pnpm. pnpm writes the versions of the `workspace:*` dependencies.
2. It reads the packed `package.json`. A `workspace:` or git specifier is an error. The metadata, `LICENSE`, `README.md` and each built file that `package.json` names must be in the tarball. A test file or a local path in a source map is an error for a held package, and a warning for a released one.
3. It examines the tarball with `publint --strict`, and with `attw` and its ESM-only profile.
4. It installs all the tarballs into an empty project.
5. It imports each package root, runs a program with the client, and starts each bin with `--help`. It also fails when the app has two copies of a package.

A held package that is private gets steps 1 to 3 only. A held package that is open for its first publish gets all the steps.

The option `--allow-git-deps` accepts the `github:` dependencies of the general packages. CI uses it until the general packages are on npm. The release workflow does not use it, because npm 12 does not install git dependencies by default.

## The one-time bootstrap

npm trusts a workflow only for a package that exists. Thus the first version of each package comes from a computer, as a staged publish. The registry keeps a staged version until the owner approves it with 2FA.

### 1. Publish the general packages

Each general repository has the file `docs/release.md`. Publish them in this order:

1. `@mark1russell7/cue` 1.0.0. Its branch `npm-release` has the release changes. Merge the branch after the publish, because its presets write `^1.0.0`.
2. `@mark1russell7/splay` 0.1.0.
3. `@mark1russell7/docker-sqlite` 0.1.0.

Then switch the monorepo to the npm versions, and examine the packages:

```sh
node scripts/use-npm-general-packages.ts
pnpm build
node scripts/check-packages.ts
```

The script examines that each version is on npm. Then it changes the specifiers, removes the git build approvals of `pnpm-workspace.yaml`, and starts `pnpm install`. Commit the result.

### 2. Stage the packages of the monorepo

```sh
npm login
node scripts/npm-bootstrap.ts --dry-run
node scripts/npm-bootstrap.ts
```

The script packs each public package with pnpm and stages it with `npm stage publish`. It skips a version that is on npm or staged. It refuses a package with a git dependency.

To publish without the approval step, publish directly. Start this command in a terminal. npm opens the browser for the 2FA. The command stops at the first failure. Start it again: it skips the versions on npm. Step 3 is then not necessary:

```sh
node scripts/npm-bootstrap.ts --publish
```

npm limits the number of new packages of one account. Then each new package fails with HTTP 429 ("rate limited exceeded"), for the staged and the direct publish. On 2026-10-12, this occurred after 25 new packages. Wait for the limit to reset, or ask npm support for a higher limit. "The sitting of a first publish" tells the steps for a group of packages.

### 3. Approve the staged versions

Start this command in a terminal. For each staged version of the packages, it starts `npm stage approve <id>`, and npm opens the browser for the 2FA:

```sh
node scripts/npm-bootstrap.ts --approve
```

You can also approve each staged version on npmjs.com.

### 4. Connect each package to the release workflow

```sh
node scripts/npm-bootstrap.ts --trust
```

The script starts `npm trust github <package> --file release.yml --repo mark1russell7/client --allow-publish` for each package, in the terminal, so npm can open the browser for the 2FA. It skips a package that trusts the workflow already, and a package that is not on npm. You can start it again at any time.

### 5. Set the repository and the packages

- The publish job has no GitHub environment, and the trusted publishers name none. The approval of a publish is the merge of a version commit to `main`, or a start by hand. Only a person who can write to `main` can do these steps. Refer to "The OIDC exchange of npm".
- The setting `Allow GitHub Actions to create and approve pull requests` is on (2026-10-17). Thus the release workflow opens the pull request "Version the packages", and nobody pushes the version commit by hand. Before 2026-10-17, the version step was a commit on `main` (ae9ed9f, 41007b6, 844a317).
- After the first release from the workflow, set "Require two-factor authentication and disallow tokens" for each package. Start this command in a terminal. npm opens the browser for the 2FA:

  ```sh
  node scripts/npm-bootstrap.ts --lock --dry-run   # Names each package with no lock, and counts the confirmations
  node scripts/npm-bootstrap.ts --lock
  ```

  npm has no command that reads this setting. Thus the script writes the day of each lock into `.changeset/npm-locks.json`, and it skips the packages of that file. Commit the file after the sitting. If you locked a package on npmjs.com, add its line to `locked` by hand before the first `--lock`: `"<name>": "YYYY-MM-DD"`. The step also names each held package that npm has. For a package with the reason `first-publish`, it asks npm first.

  npm asks for one confirmation for each package. The option to skip the second factor for 5 minutes is documented only for [`npm trust`](https://docs.npmjs.com/cli/v11/commands/npm-trust), in "Bulk Usage". [`npm access set`](https://docs.npmjs.com/cli/v12/commands/npm-access) takes one package.

### 6. Point the old packages to the new names

22 packages went to npm as `@mark1russell7/*` 0.1.0 before the scope change. After the `@procedures` packages are on npm, start this command in a terminal. For each old package on npm, it starts `npm deprecate` with the new name, and npm opens the browser for the 2FA:

```sh
node scripts/npm-bootstrap.ts --deprecate-old --dry-run
node scripts/npm-bootstrap.ts --deprecate-old
```

A user who installs an old package sees "Moved to `@procedures/<name>`". The old versions stay on npm, so nothing breaks. The command does not deprecate an old package before its new package is on npm. Start it again after the last publish.

## A release

1. For each change that users see, add a changeset: start `pnpm changeset` and answer the questions. Name only the packages that change. "The version of each package" tells the type of each one. Commit the file.
2. Start `gh workflow run release.yml --repo mark1russell7/client`, or "Release" from Actions on GitHub. With changesets on `main`, the workflow starts `pnpm version:packages`, and it opens or updates the pull request "Version the packages". That pull request has the new versions and the change logs.
3. GitHub starts no checks for a pull request that the workflow token opens. To start the checks, close the version pull request and open it again.
4. Merge the version pull request when its checks are green. Merge it with your own account: a merge with the workflow token starts no workflow. The merge starts the release workflow, and no second start is necessary. The run waits for the green CI run of the merge on `main`, and then it publishes.
5. The workflow does the checks and the strict package check. Then `scripts/publish-ci.ts` packs each version that is not on npm. A different job publishes the tarballs with provenance.
6. For each version that it publishes, the workflow makes the git tag `<name>@<version>` and a GitHub release with the change log of that version.
   - If a release made no tags or no GitHub releases, start `node scripts/release-tags.ts --commit <sha of "Version the packages">`. It makes the missing ones, and `--dry-run` tells them first. The tags and releases of 0.3.0 come from this script.
7. If the publish stops, open the run on GitHub and start "Re-run failed jobs". The jobs skip the versions that are on npm.
8. npm shows a new version some minutes after the publish. Until then, `npm view` shows the previous version.

### Who does what

- The author of a change adds its changeset. A maintainer starts the workflow to open the version pull request. The maintainer merges that pull request when its checks are green, and the merge publishes.
- The owner keeps these steps: a new public package (its bootstrap and its first publish), the trust changes on npm (`--trust` and `--lock`), and the repair of a failed release.

### The two starts of the workflow

- **A push to `main`.** Only a push that changes `packages/client/package.json` starts a run. The job `gate` compares the version in that file with the version on `main` before the push. When the two versions are different, the commit is a version commit, and the run publishes the versions of that commit. Each release has a new version of the client, so this one file is sufficient. For a different change of the file, for example a dependency, the run stops after the job `gate`.
- **A start by hand (`workflow_dispatch`).** The run works as before. With changesets, it opens or updates the version pull request. Without changesets, it publishes each version that is not on npm.

A version-commit run publishes also when a newer changeset waits at the commit. This occurs when a changeset merges after the workflow made the version pull request. The changeset stays for the next version pull request. Before this change, a start by hand at such a commit opened the next version pull request and published nothing.

A version-commit run does not start the Changesets action. With changesets, that action moves the working tree to the branch `changeset-release/main` and writes the next versions there. A pack after it packs those versions, not the versions of the commit.

The job `gate` compares the last commit of a push with the head of `main` before the push (`github.event.before`). So a push of more than one commit is a version commit when any of its commits changes the version. When the event has no such commit, the job uses the first parent.

A changed version publishes only when the merge of a version pull request made the commit. The branch of that pull request is `changeset-release/main` (the Changesets action) or `release/<version>` (a local `pnpm version:packages`). The job `gate` reads the pull request of the commit with the GitHub API. When a different pull request or a push with no pull request changes the version, the run stops with an error and publishes nothing. To publish such a commit, start the workflow by hand on `main`.

A person merges the version pull request, or turns on its auto-merge. GitHub starts no workflow for a push that the `GITHUB_TOKEN` of a workflow makes. So a merge by a bot with that token publishes nothing, and no run tells why. Then start the workflow by hand on `main`.

### One run at a time

The runs of the release workflow wait in one queue: the concurrency group `release` with `queue: max`. A run starts when the run before it ends. No run cancels a different run. Without `queue: max`, GitHub keeps only one waiting run in a group, and a newer run cancels the waiting run.

- A version merge while a release runs: the run of the merge waits. Then it publishes.
- A version merge, and then a push that changes only a dependency in `packages/client/package.json`: the second run waits until the end of the earlier run. Then its job `gate` finds no version change, and the second run stops.
- Two starts by hand: the second run waits until the end of the earlier run. Then it opens the version pull request or publishes, as before.

A push run waits for the CI run of its commit in the job `ci`, for 120 minutes or less. While it waits, the runs after it wait too.

### The jobs of the release workflow

The workflow has six jobs. Only one job starts the code of this repository, and that job gets no OIDC token. The release of `mark1russell7/template` uses the same pattern.

| Job | Permissions | What it does |
|---|---|---|
| `gate` | `contents: read`, `pull-requests: read` | It reads the version of the commit and of `main` before the push, and the pull request of the commit, with the GitHub API. It gives the kind of the run: `version-commit`, `none` or `dispatch`. |
| `ci` | `actions: read` | It stops the run when the commit has no green CI run on `main`. In a push run, it first waits for that CI run. |
| `build` | `contents: write`, `pull-requests: write` | It does the checks. Then it opens the version pull request, or it packs the versions that are not on npm. |
| `publish` | `id-token: write` | The action `npm-publish` of the template publishes the tarballs with the npm CLI. |
| `github-release` | `contents: write` | The workflow `reusable-release-tag.yml` of the template makes the git tags and the GitHub releases. |
| `latest` | `contents: write` | It makes the release of `@procedures/client` the latest release. |

- The jobs `gate` and `ci` do no checkout. They read only data from the GitHub API.
- The job `build` installs, builds and tests the code of this repository. Its write permissions are only for the version pull request.
- `scripts/publish-ci.ts` writes two artifacts of the run. The artifact `release` has `packages.txt` and the tarballs. The artifact `tags` has the plan of the GitHub releases.
- pnpm packs each package, so the tarballs have the versions of the `workspace:*` dependencies.
- On 2026-10-16, the publish of pnpm 12 got HTTP 404 for each package. Thus the npm CLI publishes the tarballs.
- The jobs `publish`, `github-release` and `latest` do no checkout and no install. They start only the pinned action and workflow of the template, and `gh`.
- When npm has each version, the job `build` writes the mode `none`, and the later jobs do not start.
- The action `npm-publish` skips each version that is on npm. Thus a second run after a partial publish is safe.
- After a failed publish, the job `github-release` still makes the tags of the versions that the run published.
- A version of an earlier run gets a tag only when npm has its provenance statement from this repository. The tag goes on the commit of that statement.

### Only a commit on main

A release publishes only a commit that is on `main`. The job `build` compares the commit of the run with `main`. The commit must be the head of `main` or an older commit of `main`.

- A manual run on the branch of a pull request publishes nothing. Merge the pull request first.
- A run that a push to `main` starts is on a commit of `main`. It passes also when `main` gets newer commits while the run waits.
- To publish a version commit again after `main` has newer commits, re-run the failed jobs of its run. When no changeset waits at that commit, you can also push the branch `release/<version>` at that commit. Then start `gh workflow run release.yml --repo mark1russell7/client --ref release/<version>`.
- GitHub refuses a tag from the workflow (HTTP 403) when the workflow files of the commit match no branch. Then the summary of the run shows a `gh release create` command. Start it with your own token, or start `scripts/release-tags.ts`.

### The OIDC exchange of npm

On 2026-10-16, npm refused the OIDC exchange of this repository with "package not found". This repository has the immutable OIDC subject of GitHub ([npm/cli#9969](https://github.com/npm/cli/issues/9969)), and each trusted publisher named the GitHub environment `npm`. The systems repository has the same subject and publishes, and its trusted publishers name no environment. So on the same day the trusted publishers of the 30 packages were made again without an environment, and the release job lost its environment. Then the workflow published 0.2.1 and 0.2.2 with OIDC and provenance.

If the exchange fails again, publish the release from the computer of the owner:

1. Merge the version pull request, or start `pnpm version:packages` and commit the result.
2. Start `git pull`, `pnpm install` and `pnpm build`.
3. In a terminal, start `node scripts/npm-bootstrap.ts --publish`. npm opens the browser for the 2FA.

A version from the computer has no provenance statement.

## A new public package

1. Make it with `lib new`, as `client/CLAUDE.md` tells.
2. Give it the metadata of the other packages: `description`, `keywords`, `homepage`, `bugs`, `repository` with `directory`, `license`, `author`, `files` and `publishConfig`.
3. Copy `LICENSE` into its folder, and add `CHANGELOG.md`.
4. Keep its own version. `lib new` gives `0.1.0`. Use `workspace:^` for each package of the workspace in its `dependencies` and `peerDependencies`.
5. Before its first release, publish it from a terminal with `node scripts/npm-bootstrap.ts --publish --only <name>`. npm shows the new package some minutes later. Then connect it with `--trust --only <name>`.
6. Start the next release soon. Since 2026-10-02, npm deletes a new trusted publisher that has no successful publish in 48 hours.

If the first publish is not possible soon, hold the package before you merge it. Refer to "Hold a package".

## The held packages

Only the owner can do the first publish of a package. A public package that npm does not have fails the job `publish` of each release. The other packages go to npm before that failure, but the run is red. Thus such a package is held.

- `.changeset/held-packages.json` names each held package, the day of the hold and the reason.
- The reason `first-publish`: npm does not have the package.
- The reason `needs-held`: a dependency of the package is held, so npm cannot install a new version of it. Its old versions stay on npm.
- The list decides what a release leaves out. `scripts/publish-ci.ts` skips each package that it names.
- A held package has `"private": true` in its `package.json`, so npm refuses it from any computer. Only a package whose group is open for the first publish has no `private`.
- Changesets still gives a held package a version and a change log for each change.
- A private package has no report of its public API, because `api-report` reads only public packages.

`node scripts/check-held-packages.ts` fails when a published package needs a held one, or when the list and a `package.json` do not agree. It also fails when a package that waits for its first publish has no place in the order. With `--npm`, it also fails when npm does not have a released package. The package check does both parts in CI and in the release workflow.

### The order of the first publishes

`.changeset/first-publish-order.json` has the held packages in groups. One group is one sitting of the owner. Each place has its reason, and a package comes after each package that it needs. A group has 22 packages or fewer, because npm refuses new packages after approximately 25 in 24 hours.

```sh
node scripts/first-publish.ts             # Prints each group, its packages and their states
node scripts/first-publish.ts --open 2    # Makes the group 2 ready for its sitting
```

npm refuses a package with `"private": true`, also in the sitting. So a group is opened in a pull request before its sitting:

1. Start `node scripts/first-publish.ts --open <group>`. It removes `private` and writes the `workspace:^` ranges.
2. Start the commands that it prints, and add an empty changeset (`pnpm changeset --empty`).
3. Merge the pull request.

The list of the held packages still names an open package, so no release publishes it. `scripts/first-publish.test.ts` starts the release plan over the real files and shows it. The package check packs, installs and imports an open package as a public one.

### The sitting of a first publish

Do a sitting soon after a release. Then npm has each version that the packages need. Start these lines in a terminal, in a clean clone:

```sh
git switch main && git pull --ff-only
pnpm install --frozen-lockfile && pnpm build
npm login
node scripts/npm-bootstrap.ts --group 1 --publish --dry-run
node scripts/npm-bootstrap.ts --group 1 --publish
node scripts/npm-bootstrap.ts --group 1 --trust
node scripts/first-publish.ts --release 1
```

What each line prints:

1. **The dry run** sends nothing. It prints `Group 1: 22 packages`, the 22 names, and `Each package is open, and npm has each dependency.` Then it prints `would publish <name>@<version>` for each package, between the notices of npm. The last line is `22 would be published, 0 on npm already, 0 wait for --approve, 0 failed.`
2. **The publish** asks for the 2FA in the browser. It prints `published <name>@<version>` for each package. The end is `22 published, 0 on npm already, 0 wait for --approve, 0 failed.` and the next command.
3. **The trust** prints `npm trust github <name> --file release.yml --repo mark1russell7/client --allow-publish --yes` for each package, and npm asks for the 2FA. The end is `Each package trusts the release workflow.` A line `wait  <name>: not on npm yet` tells that npm does not show the package yet. Start the same line again after 10 minutes.
4. **The release step** prints `back  <name>` for each package that npm has and that trusts the workflow. For each other package it prints `wait  <name>` with the cause. It takes them off the list of the held packages, and it writes the day into the order. It also writes a changeset with a PATCH for each package.

A line `no read  <name>` tells that npm refused the read, usually because it wants the second factor. The trust is then not known. In a dry run, do the step that the line gives, and start the same command again. With no `--dry-run`, the script sends the trust at once. npm refuses a second trust, so this is safe.

Ctrl-C stops the whole script. At the prompt of npm, the script also prints the command for the rest of the work.

When `The group 1 is not ready. Nothing was published.` comes, correct each line below it. The usual cause is a dependency whose new version waits for a release.

**The next release must come in 48 hours.** npm deletes a new trusted publisher that has no successful publish in 48 hours. A publish from the workflow needs a new version, so the changeset of line 4 is necessary:

1. Commit the files of line 4 on a branch, and merge the pull request.
2. Start `gh workflow run release.yml --repo mark1russell7/client`. It opens the pull request "Version the packages".
3. Merge that pull request. The run of the merge publishes each package of the group with OIDC.
4. Start `node scripts/npm-bootstrap.ts --group 1 --lock`. The packages then refuse tokens. Commit `.changeset/npm-locks.json`.

If the 48 hours went by, start the line with `--trust` again, and then the release.

**When npm gives HTTP 429,** the publish stops. It prints `npm refused it with HTTP 429, the limit of new packages of the account`, and the time of the next try. npm can show the 429 as a wrong 2FA code (EOTP). The packages before that line are on npm. Do these steps:

1. Do not try again on the same day. Each try asks for the 2FA, and npm refuses it.
2. Start the lines with `--trust` and `--release 1` for the packages that are on npm. The two lines skip the others.
3. After the printed time, start the lines with `--publish`, `--trust` and `--release 1` again. Each line skips the packages that are ready.

The second sitting is the same with the group 2, a day or more after the first one. Open the group 2 first.

### Hold a package

1. Add `"private": true` to its `package.json`, and add its name to `.changeset/held-packages.json`.
2. A new package has the reason `first-publish`. Give it a place in `.changeset/first-publish-order.json`, with its reason, after each package that it needs. Start a new group when the last group has 22 packages. If the group is open, do not add `private`.
3. Start `node scripts/check-held-packages.ts --npm`. Hold each published package that it names, with the reason `needs-held`.
4. Remove `test/api/public-api.txt` of each held package that is private. A package of an open group keeps its report.

### Bring one package back

For a group, "The sitting of a first publish" has the lines. These steps are for one package that cannot wait for its group. Here the first publish comes before the merge. Until npm has the package, the package check of the pull request fails.

1. Make a branch from `main`. Bring back the held dependencies of the package first, or in the same branch.
2. Remove `"private": true` from its `package.json`, and remove its name from `.changeset/held-packages.json`. Write the day into its place of the order as `"published": "YYYY-MM-DD"`. Change each `workspace:*` of its `dependencies` to `workspace:^`.
3. Start `node scripts/check-held-packages.ts`. It names each package that also can come back, and each dependency that is still held.
4. Start `pnpm install` and `pnpm build`. Then start `pnpm exec api-report update packages/<folder>`, and commit the report.
5. Give the package a changeset, and open the pull request.
6. The owner starts `node scripts/npm-bootstrap.ts --publish --only <name>` on the branch, in a terminal. Give 25 names or fewer. The npm registry limits the number of new packages in 24 hours.
7. The owner starts `node scripts/npm-bootstrap.ts --trust --only <name>`.
8. Merge the pull request, and start the next release in 48 hours or less. The npm registry deletes a new trusted publisher that has no publish in that time.

`@procedures/mark` has the reason `needs-held`. It comes back when each package that it needs is on npm. It needs no first publish.
