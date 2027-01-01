# @procedures/npm

[![npm](https://img.shields.io/npm/v/@procedures/npm?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/npm)

```sh
npm install @procedures/npm
```

The npm registry as procedures. The package reads the fields and the dist-tags of a package, and gives the user name of the login. It also lists the files of a tarball, deprecates versions, and reads the security advisories of packages from OSV.

Each procedure but `npm.lag` and `npm.advisories` starts the npm CLI through `shell.run` of `@procedures/shell`. It gives an argument list to npm, and no shell reads it. The options come first, then `--`, then the values. After `--`, the CLI reads no option, so a value that starts with `-` stays a value.

## The procedures

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `npm.view` | `package`, `fields`, `registry` | `data`: the JSON of `npm view --json` | reads fs and network |
| `npm.distTags.list` | `package`, `registry` | `tags`: each tag and its version | reads fs and network |
| `npm.distTags.add` | `package`, `version`, `tag`, `confirm`, `otp`, `registry` | the result of npm | writes network, destructive, idempotent |
| `npm.distTags.remove` | `package`, `tag`, `confirm`, `otp`, `registry` | the result of npm | writes network, destructive, idempotent |
| `npm.whoami` | `registry` | `username` | reads fs and network |
| `npm.pack` | `dryRun` (default `true`), `destination` | `data`: the JSON of `npm pack --json` | writes fs and process |
| `npm.deprecate` | `package`, `message`, `confirm`, `otp`, `registry` | the result of npm | writes network, not destructive, idempotent |
| `npm.lag` | `repo`, `lock`, `facts` | the counts of one repository, and `behind`: each dependency that is behind | none |
| `npm.advisories` | `packages`, `timeout` | `advisories`: the ids of the OSV advisories of each package | reads network |

- Each input also takes `cwd` and `timeout`, but not that of `npm.lag` and `npm.advisories`. `npm.lag` is a calculation on its input.
- `npm.advisories` sends its requests through `http.request` of `@procedures/http`, so the host policy of that module applies.
- The result of npm has `exitCode`, `stdout`, `stderr`, `success` and `duration`. A failed command does not throw: `success` is `false`.
- The npm CLI reads its configuration on the disk (`.npmrc`), so the reads of the registry also read `fs`.

## The writes to the registry

`npm.distTags.add`, `npm.distTags.remove` and `npm.deprecate` change the registry for each user of the package. Their input must have `confirm: true`, or the call fails before npm starts.

- `npm.distTags.add` moves a tag from its earlier version. Each install of `<package>@<tag>` then gets the new version.
- `npm.deprecate` keeps the versions and their files. Only the message changes, so it is not destructive. An empty message removes the deprecation.
- An account with two-factor authentication needs `otp`, the one-time password.

```typescript
import { createRegistry, invokePath } from "@procedures/client";
import { npmModule } from "@procedures/npm";

const registry = createRegistry(npmModule);

const view = await invokePath(["npm", "view"], { package: "zod", fields: ["version"] }, { registry });

await invokePath(
  ["npm", "deprecate"],
  { package: "my-package@<2.0.0", message: "Use version 2", confirm: true },
  { registry },
);
```

## The tarball

`npm.pack` is a dry run by default: the CLI lists the files of the tarball and writes no tarball. With `dryRun: false`, the CLI writes the tarball into `destination`, or into the folder of the package. The CLI also starts the `prepack`, `prepare` and `postpack` scripts of the package, in a dry run too.

```sh
mark npm pack --cwd packages/app
```

## The use measures

The entry `@procedures/npm/measures` reads how much a package is used, from free public sources. It has no Node built-in, so a browser can also use it.

Each measure is a pair of pure functions. The request builder gives the URL and the `Accept` header. The extractor reads the body text of the response into typed rows. Neither function sends a request.

| Measure | Request builder | Extractor | Row |
|---|---|---|---|
| npm downloads | `downloadsRequests(packages, period)` | `extractDownloads` | `DownloadsRow` |
| deps.dev versions | `depsDevPackageRequest(name)` | `extractDepsDevPackage` | `DepsDevPackage` |
| deps.dev dependents | `depsDevDependentsRequest(name, version)` | `extractDepsDevDependents` | `DepsDevDependents` |
| jsDelivr hits | `jsdelivrHitsRequest(name, period)` | `extractJsdelivrHits` | `JsdelivrHits` |
| The version of a tag | `registryVersionRequest(name, tag)` | `extractRegistryVersion` | `RegistryVersion` |
| The abbreviated document | `registryDocumentRequest(name)` | `extractRegistryDocument` | `RegistryDocument` |
| The publish time of each version | `registryReleasesRequest(name)` | `extractRegistryReleases` | `RegistryRelease` |

- The npm downloads include the installs through other packages. The deps.dev dependents include the indirect dependents. Thus both measures include transitive use.
- `downloadsRequests` puts up to 128 packages without a scope into one bulk request. Each package with a scope gets its own request.
- The request builders accept the name of each existing package. Some old packages have names that a new package cannot have, for example `JSONStream`. `assertExistingPackageName` applies the rules of npm for these names.
- An extractor puts each package that the source does not know into `missing`. A body of another shape, for example a rate limit, throws an error that names the URL.
- The dependents need a version. `extractDepsDevPackage` gives the default version.

The caller gives the fetch. `measure(fetch, request, extract)` sends one request and reads the response. `globalThis.fetch` fits the type `MeasureFetch`. A crawler can use the request builder and the extractor in its own recipe.

```typescript
import { downloadsRequests, extractDownloads, measure } from "@procedures/npm/measures";

for (const request of downloadsRequests(["sockette", "@stomp/stompjs"], "last-week")) {
  const { rows, missing } = await measure(globalThis.fetch, request, extractDownloads);
}
```

`measure` does not wait between two requests. Keep the pace of each source: the npm downloads API refuses fast series of requests with HTTP 429.

### A placeholder version

The first publish of a new package puts a version `0.0.0-<tag>` on the registry, and npm gives that version the dist-tag `latest`. `isPlaceholderVersion(version)` tells such a version from a release. `releasedLatest(distTags)` gives the version of `latest`, or `null` when the package has no release.

## The lag of dependencies

The entry `@procedures/npm/lag` tells how far the dependencies of repositories are behind. Each function is pure, so a browser can also use it. The caller reads the lockfiles and gets the release dates, for example with `registryReleasesRequest`.

| Function | What it gives |
|---|---|
| `importersText(lock)` | The `importers` part of the text of a pnpm lockfile. A lockfile of pnpm 12 with two documents gives the part of the project. |
| `lockDeps(lock)` | The direct dependencies of each importer of a parsed lockfile, with the resolved version. |
| `versionGap(resolved, latest)` | `current`, `patch`, `minor`, `major`, `ahead` or `unknown`. Before `1.0.0` a minor step counts as major. |
| `lagDays(times, resolved, latest)` | The days between the two releases. |
| `depLags(deps, facts)` | The lag of each dependency. |
| `repoLag(repo, lags)` | The counts of one repository. |
| `packageLags(rows, isOwn)` | The same lag by package, with the repositories that have an old version of it. |
| `lagSummary(rows, updates, now, options)` | The numbers over all repositories and the age of the open update pull requests. |
| `updateKind(title)` | The kind of an update pull request of the shared Renovate preset, for example `npm-patch`. |

- A dependency with no facts of npm has the gap `unknown`. It does not count in the share of the current dependencies.
- `lagSummary` counts the updates by kind with `kindOf(title)` of the caller, because each update bot has its own titles. `updateKind` is such a function. `AUTOMERGE_KINDS` has the kinds that the shared preset merges with no person.
- `npm.lag` is the call form of `repoLag(repo, depLags(lockDeps(lock), facts))`. Its input is JSON: the lockfile as data, and the facts of each package.

```typescript
import { depLags, lockDeps, repoLag } from "@procedures/npm/lag";

const facts = { zod: { latest: "4.1.0", times: { "4.0.0": "2026-01-01T00:00:00Z", "4.1.0": "2026-01-11T00:00:00Z" } } };
const lock = { importers: { ".": { dependencies: { zod: { specifier: "^4.0.0", version: "4.0.0" } } } } };
const row = repoLag("site", depLags(lockDeps(lock), (name) => facts[name as "zod"]));
// row.minor is 1, and row.lagDaysSum is 10
```

## The advisories of packages

[OSV](https://osv.dev) is a public database of vulnerabilities and malicious packages. The entry `@procedures/npm/osv` reads it for npm packages. It has no Node built-in.

| Export | What it gives |
|---|---|
| `osvBatchRequest(queries, api?)` | The request of one batch: the method, the URL, the headers and the body. A batch has at most `OSV_BATCH_LIMIT` queries. |
| `osvBatch(answer, queries)` | The `rows` of a parsed answer, the `next` queries, and the count of the `bad` parts. An error body gives `null`. |
| `readOsvAdvisories(fetch, packages, api?)` | One row for each package, over all batches and pages. |

- A caller with its own pace uses the first two functions. When `next` has queries, the caller sends them in a new batch.
- A read that is not complete gives an `OsvError` and no rows. A package with a lost advisory looks like a safe package.
- The codes are `OSV_STATUS`, `OSV_ANSWER` and `OSV_PAGES`. The message names no package. The function sends no failed request again.
- `readOsvAdvisories` refuses a name that cannot exist, for example `zod@4.0.0`. `osvBatchRequest` does not examine the names.
- The ids are those of all versions of a package. The record of an id tells which versions it affects.
- OSV gets the names of the packages. Do not send the name of a private package.

```typescript
import { readOsvAdvisories } from "@procedures/npm/osv";

const rows = await readOsvAdvisories(fetch, ["minimist", "zod"]);
// [{ package: "minimist", ids: ["GHSA-..."] }, { package: "zod", ids: [] }]
```

## An install that starts again

Sometimes a pnpm install stops with "concurrent package import did not settle". `installOrCopy(args, start)` of `@procedures/npm/install` starts such an install one more time, with the import method `copy`. Each other failure gets no second start. `start` is a function of the caller that starts pnpm and gives its exit code and its output.

## How the package finds npm

On Windows, `npm` is a `.cmd` file, and Node starts a `.cmd` file only through a shell. So `resolveNpm()` finds the `npm-cli.js` script of the npm of this Node, and starts it with Node. When the npm CLI starts the process, the script comes from `npm_execpath`.

## Related packages

- [`@procedures/shell`](../client-shell): the shell module that runs npm.
- [`@procedures/http`](../http): the HTTP module that sends the requests of `npm.advisories`.
- [`@procedures/pnpm`](../client-pnpm): pnpm as procedures.
- [`@procedures/client`](../client): the core.
