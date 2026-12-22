# @procedures/api-report

[![npm](https://img.shields.io/npm/v/@procedures/api-report?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/api-report)

The functions of [`@mark1russell7/api-report`](https://www.npmjs.com/package/@mark1russell7/api-report) as procedures: the report of the public API of a package, its diff, its model and its page of each export. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/api-report @procedures/client
```

A host registers the procedures with `createRegistry(apiReportModule)`, or with `import "@procedures/api-report/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 26 procedures in the namespace `apiReport`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

The procedures that take a folder read its files. The other procedures read nothing and write nothing.

- `apiReport.runReports` writes: with the command `update`, it replaces the reports and the pages.
- A host with a file root examines the folder of `packageReport`, `packageModel`, `readConfig` and `workspaceGlobs`.
- Such a host refuses `apiReport`, `entriesOf`, `globFolders`, `packageFolders`, `reportFolders` and `runReports`. Their inputs can name a file outside the root.

`apiReportManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

| Function | Reason |
| --- | --- |
| `globToRegExp` | Its result is a `RegExp`. `apiReport.globFolders` gives the folders of a glob. |
| `referencePage` | It has two signatures. `apiReport.packageModel` gives the model of the page. |
| `runCli` | It needs functions for its output. `apiReport.runReports` gives the same result as data. |

## Update the manifest

After an update of `@mark1russell7/api-report`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package api-report
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
