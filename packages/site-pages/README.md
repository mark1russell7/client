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

The package has 107 procedures in the namespace `sitePages`. `sitePages.build` makes the pages of a repository. `sitePages.parseChangelog` and `sitePages.sitemapXml` give the parts of a page as data.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

The procedures that read files, start git or use the network name these effects in the manifest. `sitePages.build` and `sitePages.writeKpi` also write files. The other procedures read nothing and write nothing.

A host with a file root refuses `sitePages.build`, `sitePages.readReleases`, `sitePages.readStatusBoard`, `sitePages.globFiles`, `sitePages.readChangelogs` and `sitePages.siteFonts`. Their inputs can name a folder outside the root.

`sitePagesManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

12 functions of the library have no procedure:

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

The file `wraps.entries.json` names the other entries of the library, which have no procedures yet.

## Update the manifest

After an update of `@mark1russell7/site-pages`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package site-pages
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
