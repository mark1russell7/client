# @procedures/pdf

[![npm](https://img.shields.io/npm/v/@procedures/pdf?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/pdf)

```sh
npm install @procedures/pdf @procedures/client
```

HTML to PDF with a headless Chromium browser that is already on the host: Microsoft Edge, Google Chrome or Chromium. The package does not download a browser. The package also joins PDF files into one PDF file with `pdfunite` of Poppler.

A host registers the procedure with `createRegistry(pdfModule)`, or with `import "@procedures/pdf/register"` for the global registry. The package root and `./module` register nothing.

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `pdf.render` | It prints an HTML text or an HTML file to a PDF file, and gives the path and the size of the file. | reads `fs`, `network` and `process`, writes `fs` and `process`, destructive |
| `pdf.join` | It joins PDF files into one PDF file, in order, and gives the path and the size of the file. | reads `fs` and `process`, writes `fs` and `process`, destructive |

The section [The join](#the-join) tells about `pdf.join`.

### `pdf.render`

- The input has `html` or `file`, not the two. It also has `output`, `executable`, `args` and `timeout`.
- `header`, `footer` and `paper` set the sheet, in inches. `waitFor` is an expression that the print waits for, and `loadMs` limits the wait for the load.
- The input has no address of a page. A caller of a network could then read a page of the local network. Use `renderPdf` with a `hostPolicy` for an address.
- Without `output`, the PDF file goes into a new temporary folder. The caller moves or deletes it.
- An existing output file is replaced. So the procedure is destructive.
- The page can load images, fonts and scripts from the network. So the procedure reads `network`.
- The caller can choose the browser program. So the procedure writes `process`.

```ts
import "@procedures/pdf/register";

const { path, bytes } = await client.call(["pdf", "render"], {
  html: "<h1>Menu</h1><p>Soup of the day</p>",
  output: "menu.pdf",
});
```

## The functions

The package root also gives the functions without a registry. Their home is [`@procedures/browser`](../browser), and this package gives them again, so no caller breaks. New code imports them from `@procedures/browser`, which also takes screenshots.

- `renderPdf(options)` prints the page and gives `{ path, bytes, browser }`. The options are the input of `pdf.render`, and `signal`, `env`, `platform` and `runner`.
- `findBrowser(options)` gives the path of the browser program, or `undefined`.
- `browserCandidates(platform, env)` gives the paths that the search examines.
- `pdfArgs(page, output, profile, extra)` gives the argv of the browser.
- `isPdfFile(path)` tells if a file starts with `%PDF`.

## The browser

The search uses the first of these:

1. The input `executable`.
2. The environment variable `BROWSER_PROGRAM`, then its old name `PDF_BROWSER`, then `CHROME_PATH`.
3. On Windows: Chrome and Chromium, then Edge, in `Program Files`, `Program Files (x86)` and `LOCALAPPDATA`.
4. On macOS: the app bundles of Chrome, Edge and Chromium in `/Applications` and `~/Applications`.
5. The `PATH`: `google-chrome`, `google-chrome-stable`, `chromium`, `chromium-browser`, `microsoft-edge` and `microsoft-edge-stable`. On Windows, `chrome.exe` and `msedge.exe`.

When the search finds no browser, the procedure gives an error that names `BROWSER_PROGRAM`.

## The print

The print is `renderPdf` of [`@procedures/browser`](../browser). The browser starts with argv, not through a shell, and it prints over the Chrome DevTools Protocol.

- An HTML text goes into a temporary file first.
- The temporary profile keeps the print apart from a browser that the user has open.
- The default time limit is 60 seconds. At the limit, or when the signal of the call aborts, the process tree of the browser stops.
- The output has `incomplete: true` when the page did not finish its load, and `pageErrors` when its scripts had errors.
- After the print, the procedure examines the file. A missing file, an empty file or a file that does not start with `%PDF` gives an error.
- A browser that runs as root, for example in a container, needs `args: ["--no-sandbox"]`.

## The join

`pdf.join` joins PDF files into one PDF file. The pages of the first file come first. For example, a long report printed in parts, one browser tab for each part, becomes one file. The peak memory of each tab stays small.

```ts
import "@procedures/pdf/register";

const { path, bytes, files } = await client.call(["pdf", "join"], {
  files: ["report-part-1.pdf", "report-part-2.pdf", "report-part-3.pdf"],
  output: "report.pdf",
});
```

- The input has `files` (1 or more PDF files, in order), `output` and `tool`.
- The output has `path` (the absolute path of the file), `bytes` and `files` (the number of input files).
- The default program is `pdfunite` from the `PATH`. The input `tool` gives a different path of the program.
- The program starts with argv through `shell.run` of `@procedures/shell`, not through a shell. So the module of the shell comes with the module of this package.
- An existing output file is replaced. So the procedure is destructive.
- The output file cannot also be an input file. A path cannot start with `-`, because `pdfunite` reads it as an option. Give `./-name` for such a file.
- When the program is not on the host, the procedure gives a `PdfToolMissingError`. The error names the program and tells that the program is in Poppler.
- Under a root of the files, the host refuses `pdf.join`, because the caller chooses the program.

### Poppler

`pdfunite` is a program of Poppler:

- On Linux, install the package `poppler-utils`.
- On macOS, start `brew install poppler`.
- On Windows, install a Poppler build. Then give the path of `pdfunite.exe` in `tool`, or put its folder on the `PATH`.

### The functions of the join

- `pdfJoinArgs(files, output)` gives the argv of `pdfunite`: the input files in order, then the output file. It throws when there is no input file, and when the output file is also an input file.
- `joinPdf(options, ctx)` starts the join through `ctx.client` and gives `{ path, bytes, files }`. The options are the input of `pdf.join`, and `timeout` (default: 120 seconds).
- `PdfToolMissingError` is the error of a missing program. Its `code` is `PDF_TOOL_MISSING`, and its `tool` is the program.
- `PDFUNITE` is the default program, and `DEFAULT_JOIN_TIMEOUT_MS` is the default time limit.
