# @procedures/site-pages

[![npm](https://img.shields.io/npm/v/@procedures/site-pages?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/site-pages)

The functions of [`@mark1russell7/site-pages`](https://www.npmjs.com/package/@mark1russell7/site-pages) as procedures: the release page and the status page of a repository, and the build tools of a static site. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/site-pages @procedures/client
```

A host registers the procedures with `createRegistry(sitePagesModule)`, or with `import "@procedures/site-pages/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 147 procedures. 107 of them come from the root entry of the library, in the namespace `sitePages`. `sitePages.build` makes the pages of a repository. `sitePages.parseChangelog` and `sitePages.sitemapXml` give the parts of a page as data.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

40 procedures come from the other entries of the library:

| Namespace | Procedures | What they do |
| --- | --- | --- |
| `sitePages.chrome` | 4 | The theme after a theme, the text of a hash, and the next part for a key. |
| `sitePages.config` | 3 | The config of a site from its file or from the inputs of a workflow. |
| `sitePages.explorer` | 13 | The state and the views of a record of measured points, as data for a chart. |
| `sitePages.offline` | 9 | The files of an offline site: the list, the cache name, the worker and the web manifest. |
| `sitePages.react` | 8 | The data parts of a docs site: page fields, labels, slugs and colors. |
| `sitePages.vite` | 3 | The base path, the data of a build and the script of the theme. |

The first call of a procedure of these entries loads its entry. The procedures `sitePages.react.*` need the package `react`, an optional peer.

The procedures that read files, start git or use the network name these effects in the manifest. `sitePages.build` and `sitePages.writeKpi` also write files. `sitePages.vite.siteBase` and `sitePages.vite.buildInfo` read the environment. The other procedures read nothing and write nothing.

A host with a file root refuses `sitePages.build`, `sitePages.readReleases`, `sitePages.readStatusBoard`, `sitePages.globFiles`, `sitePages.readChangelogs` and `sitePages.siteFonts`. Their inputs can name a folder outside the root.

`sitePagesManifest` gives the names, the schemas and the effects of each procedure of the root entry. Each other entry has its own manifest, for example `sitePagesOfflineManifest`.

## The functions with no procedure

12 functions of the root entry have no procedure:

| Function | Reason |
| --- | --- |
| `answerRequest` | The input route is an object with the method request. JSON cannot carry it. |
| `fontPreloadPlugin` | The result holds an object with the method configResolved. JSON cannot carry it. |
| `githubGreenRun` | It needs a function in the input options.fetch. It has an effect, so a call as data cannot give it. |
| `githubOpenWork` | It needs a function in the input options.fetch. It has an effect, so a call as data cannot give it. |
| `githubReleaseLag` | It needs a function in the input options.fetch. It has an effect, so a call as data cannot give it. |
| `githubReleases` | It needs a function in the input options.fetch. It has an effect, so a call as data cannot give it. |
| `npmPublishTimes` | It sends a request to the registry address of its input, and the address can name a private host of the network of the host. The procedures of @procedures/npm read the registry. |
| `parseBuildArgs` | The result holds the function fetch. JSON cannot carry it. |
| `prerenderRoutes` | The input options.browser is an object with the method newContext. JSON cannot carry it. |
| `renderImages` | The input browser is an object with the method newContext. JSON cannot carry it. |
| `runCli` | It needs a function in the input io.stdout. It has an effect, so a call as data cannot give it. |
| `staticSitePlugin` | The input options is an object with the method pages. JSON cannot carry it. |

40 functions of the other entries have no procedure. `wraps.unwrapped.json` gives the reason of each:

- The components and the hooks of React, and the functions that change a page, work only in a browser.
- The plugins of Vite and the stores are objects with methods.
- `commitTime` of `/vite` gives a variable of its input to git as an argument, and that argument can be an option of git.
- `rehypeScrollCue` of `/vite` changes the tree of its input in place.

The file `wraps.entries.json` names the entry `/demo`, which has only browser parts.

## Update the manifest

After an update of `@mark1russell7/site-pages`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package site-pages
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
