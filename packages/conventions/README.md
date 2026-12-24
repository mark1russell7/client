# @procedures/conventions

[![npm](https://img.shields.io/npm/v/@procedures/conventions?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/conventions)

The functions of [`@mark1russell7/conventions`](https://www.npmjs.com/package/@mark1russell7/conventions) as procedures: the conventions check of a repository: its rules, the map of homes, the workflow readers and the release notes. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/conventions @procedures/client
```

A host registers the procedures with `createRegistry(conventionsModule)`, or with `import "@procedures/conventions/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 142 procedures in the namespace `conventions`. It also has 7 procedures in `conventions.permissions` and one procedure in `conventions.workspace`. `conventions.runChecks` gives the result of each rule on a repository. `conventions.findHomes` gives the home of an area of code from words. `conventions.permissions.walkGaps` finds the permissions that a caller workflow does not grant to a called workflow.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

The procedures that read files, start a program or use the network name these effects in the manifest. `conventions.runFix` also writes the files of a repository. The other procedures read nothing and write nothing.

A host with a file root refuses `conventions.runChecks`, `conventions.runFix`, `conventions.globFolders`, `conventions.packageFolders`, `conventions.workspace.reportFolders`, `conventions.isServerPackage` and `conventions.repositoryIsPublic`. Their folders are fields of an input object or globs, so the root cannot examine them.

`conventionsManifest`, `conventionsPermissionsManifest` and `conventionsWorkspaceManifest` give the names, the schemas and the effects of each procedure.

## The functions with no procedure

19 functions of the root entry have no procedure:

| Function | Reason |
| --- | --- |
| `callPermissionsRule` | The result is a rule, an object with the method check. The procedure conventions.runChecks starts each rule. |
| `createContext` | The result holds an object with the method gitFiles. JSON cannot carry it. |
| `defaultOptions` | The input rule is an object with the method check. JSON cannot carry it. |
| `githubFetch` | It downloads each address of its input, and an address can name a private host of the network of the host. The procedures of @procedures/http download a text from the hosts of an allowlist. |
| `globToRegExp` | The result holds a RegExp. JSON cannot carry it. |
| `installHook` | It needs a function in the input io.stdout. It has an effect, so a call as data cannot give it. |
| `npmLookup` | It sends a request to the registry address of its input, and the address can name a private host of the network of the host. The procedures of @procedures/npm read the registry. |
| `parseConfig` | The input rules is an object with the method check. JSON cannot carry it. |
| `parseRuleConfig` | The input rule is an object with the method check. JSON cannot carry it. |
| `prePush` | It needs a function in the input io.stderr. It has an effect, so a call as data cannot give it. |
| `publishedMinorRule` | The result is a rule, an object with the method check. The procedure conventions.runChecks starts each rule. |
| `runCli` | It needs a function in the input io.stdout. It has an effect, so a call as data cannot give it. |
| `runGit` | It starts git with each argument of its input, and an option of git can start another program. The procedures of @procedures/git give the reads of git with typed inputs. |
| `runGitShow` | It gives a name of its input to git show as an argument, and the option --output of git writes a file. The procedures of @procedures/git give the reads of git with typed inputs. |
| `runPrePushArgs` | It needs a function in the input io.stderr. It has an effect, so a call as data cannot give it. |
| `sharedDocsRule` | The result is a rule, an object with the method check. The procedure conventions.runChecks starts each rule. |
| `showFiles` | The input context is an object with the method git. JSON cannot carry it. |
| `signaturesOf` | The result holds a RegExp in the field pattern. JSON cannot carry it. |
| `unreleasedChangeRule` | The result is a rule, an object with the method check. The procedure conventions.runChecks starts each rule. |

The functions `callGaps` and `workflowGaps` of `/permissions` need a function that reads a file of the template. `conventions.permissions.walkGaps` does the same walk on the files of its input, and `needs` names the files to read next.

The root entry has each function of `/owners`, and each function of `/workspace` except `reportFolders`. Thus the procedures of the root cover them. The file `wraps.entries.json` and the file `wraps.unwrapped.json` hold these decisions.

## Update the manifest

After an update of `@mark1russell7/conventions`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package conventions
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
