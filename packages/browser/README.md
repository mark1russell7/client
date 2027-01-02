# @procedures/browser

[![npm](https://img.shields.io/npm/v/@procedures/browser?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/browser)

```sh
npm install @procedures/browser
```

This package finds a Chromium browser that is already on the host: Microsoft Edge, Google Chrome or Chromium. It renders a page with that browser: a PDF file or a screenshot. The package does not download a browser. It also finds and reads the bookmarks files of the profiles of Chrome, Edge and Chromium.

Each render uses one headless run. The run starts the browser one time, with argv, in a new temporary folder with its own profile. A render is a browser session of one page: the browser prints or takes the picture over the Chrome DevTools Protocol.

The package has no procedures. The procedure `pdf.render` is in [`@procedures/pdf`](../pdf).

## A screenshot

```ts
import { renderScreenshot } from "@procedures/browser";

const { path, bytes, format } = await renderScreenshot({
  url: "https://example.com/",
  output: "example.jpg",
  size: { width: 1280, height: 800 },
});
```

- Give one of `url`, `html` and `file`. The address of `url` starts with `http:`, `https:` or `file:`. The function refuses other addresses.
- The format is PNG, JPEG or WebP. The extension of `output` sets the format: `.png`, `.jpg`, `.jpeg` or `.webp`. Without `output`, the option `format` sets it, and the default is PNG.
- The option `format` and the extension of `output` must agree. Otherwise the function gives an error before it starts the browser.
- The default size of the page is 1280 by 800 CSS pixels. Each side is an integer from 1 to 16384.
- The page has the width of `size`, also a narrow page: the width comes from the Chrome DevTools Protocol. A flag for the window size gives a page of 390 px the layout of approximately 500 px.
- The option `budget` gives the scripts and the timers of the page more virtual time before the picture, in milliseconds. Without it, the picture follows the load event.
- The page can load each address that it names. Give an address that you trust, or a page of your own.

### A screenshot as bytes

```ts
import { renderScreenshotBytes } from "@procedures/browser";

const { data, format } = await renderScreenshotBytes({ url: "https://example.com/", format: "jpeg" });
const picture = `data:image/jpeg;base64,${Buffer.from(data).toString("base64")}`;
```

- `renderScreenshotBytes` has the options and the errors of `renderScreenshot`, with no `output`. It gives the picture as a `Uint8Array`.
- The function writes the picture to a new temporary folder, and reads it. Then it removes the folder, also after an error.

## A PDF file

```ts
import { renderPdf } from "@procedures/browser";

const { path, bytes } = await renderPdf({ html: "<h1>Menu</h1><p>Soup of the day</p>", output: "menu.pdf" });
```

- Give one of `html`, `file` and `url`. A page file that is missing gives an error with its path, before the start of the browser.
- After the print, the function examines the file. A file with no `%PDF` header in its first 1024 bytes gives an error.
- The print has no header and no footer, the page size of the CSS, and the backgrounds.
- The options `header` and `footer` are HTML texts. An element with the class `pageNumber`, `totalPages`, `date`, `title` or `url` gets that value.
- The option `paper` gives the width and the height of the sheet, in inches. It replaces the page size of the CSS.

### The page count of a PDF file

```ts
import { readFileSync } from "node:fs";
import { pdfPageCount, renderPdf } from "@procedures/browser";

const { path } = await renderPdf({ file: "binder.html" });
const pages = pdfPageCount(readFileSync(path));
```

- `pdfPageCount(bytes)` reads the page tree of the last trailer. The count of a file with incremental updates is the count of its last version.
- It reads the plain objects, and the object streams with no filter or with the filter `/FlateDecode`. It does not decrypt.
- The object streams of a file have a limit after their filters: 64 bytes for each byte of the file, and 64 MB at most (`DEFAULT_MAX_INFLATED_BYTES`). The option `maxInflatedBytes` replaces the two limits, and `Infinity` is no limit. Over the limit, the function gives an error.
- A damaged object does not stop the read.
- The time and the memory of the read grow linearly with the size of the file. A damaged file that needs a longer scan gives an error.
- Data that is not a PDF file, or a file with no page tree that it can read, gives an error.

## Many pages with one browser

Each `renderPdf` call starts a new browser. A browser session starts one browser for many pages. Each page opens in a new tab over the Chrome DevTools Protocol, and the tab closes after its file.

```ts
import { withBrowserSession } from "@procedures/browser";

const pages = ["<h1>One</h1>", "<h1>Two</h1>"];
await withBrowserSession({ timeout: 60_000 }, async (session) => {
  for (const [index, html] of pages.entries()) await session.printPdf({ html }, `binder/page-${index}.pdf`);
});
```

- `openBrowserSession(options)` starts the browser, and gives the session. `withBrowserSession(options, use)` also closes the session after `use`, also when `use` throws.
- The options are those of the table [The options of each render](#the-options-of-each-render), without `output` and `runner`. The search of the browser is the search of `findBrowser`.
- With `sharedStorage: false`, each page has its own cookies and its own storage, as a private window. The default is `true`: the pages share them, for example after a login. A later version changes the default to `false`, so give the value that the work needs.
- `session.printPdf(source, output, options)` prints one page. The source is `{ file }`, `{ html }` or `{ url }`. The address of `url` starts with `http:`, `https:` or `file:`.
- The print has the settings and the options of `renderPdf`.
- The PDF file comes as a stream in parts of 1 MB, so a large file does not make one large message.
- An existing output file changes only after the check of the new file, in one step.
- `session.screenshot(source, output, options)` takes a picture of the window. The options `format`, `size` and `budget` are as for `renderScreenshot`. A page that does not load gives an error. With `errorPage: true`, it gives a picture of the error page of the browser.
- The `timeout` of the session is the time limit of each page. A page can give its own `timeout` and `signal`. At the limit, the tab closes, and the next page can start.
- When the `signal` of the session aborts, the session closes. A crash of the browser gives its error to each pending page and each next page.
- `session.close()` stops the browser and its process tree, and removes the temporary profile.
- The browser starts with the flag `--remote-debugging-pipe`, so the session uses no network port. `sessionArgs(profile, extra)` gives the argv.
- With the option `hostPolicy`, each page of the session goes through one policy proxy.
- The speed gate of the integration tests compares 4 pages of a session with 4 renders.

### A raw connection

`CdpConnection` gives the calls and the events of the protocol. It is for a test that clicks, types or drops a file. Its owner closes it in two steps:

```ts
import { CdpConnection, findBrowser, pipeLauncher, sessionArgs } from "@procedures/browser";

const program = findBrowser() ?? "google-chrome";
const connection = new CdpConnection(pipeLauncher(program, sessionArgs("/tmp/profile")));
console.log(await connection.send("Browser.getVersion"));
await connection.send("Browser.close");
await connection.transport.close(5_000);
```

The second step waits for the end of the browser, at most 5 seconds. Then it stops the process tree. An error of a listener of an event ends the connection, and `onClosed` gets the error.

## The options of each render

| Option | What it does |
|---|---|
| `output` | The path of the file. The default is a file in a new temporary folder. The caller moves or deletes it. |
| `executable` | The browser program. When it is set, the search does not occur. |
| `args` | More flags for the browser, after the default flags. A browser that runs as root, for example in a container, needs `["--no-sandbox"]`. |
| `folder` | The folder that gets each temporary folder. The default is the temporary folder of the system. |
| `timeout` | The time limit, in milliseconds. The default is 60000. 0 and `Infinity` are no limit, and a negative number is an error. |
| `signal` | When the signal aborts, the browser stops. The reason of the signal is the cause of the error. |
| `answer` | With `"ok"`, a web page with a status that is not from 200 to 299 gives an error. |
| `loadMs` | The time for the load event, in milliseconds. After it, the file shows the page as it is, and the result has `incomplete: true`. |
| `waitFor` | An expression of JavaScript. The render waits after the load event until its value is true. |
| `launcher` | The function that starts the browser. The default is `pipeLauncher`. The tests give their own. |
| `clock` | The clock of the time limits. The default is the real clock. A test gives a fake clock. |
| `runner` | Deprecated: give `launcher`. The function that runs the browser with the flags of `pdfArgs` or `screenshotArgs`. The version 1.0.0, or the first version after 2027-12-31, removes it. |
| `hostPolicy` | The host policy of each request of the browser, from `@procedures/http`. The section [The host policy](#the-host-policy) tells more. |
| `onHostRefusal` | This function gets each request that the host policy refused. It needs `hostPolicy`. |

- The browser starts through `spawnProgram` of `@procedures/shell`, with argv and no shell. The calls go through a pipe of the browser, not through a network port. Only a call with `runner` uses the flags of a print.
- At the time limit, or when the signal aborts, the process tree of the browser stops. The browser gets some seconds to stop, so the error can come later than the limit.
- The browser gets the environment of this process. The option `env` changes only the search of the browser.
- A dialog of a page gets an answer at once, so it does not hold the render. The print follows a redirect of a script, and a refresh of 0 seconds.
- The temporary profile keeps the render apart from a browser that the user has open.
- A missing file, an empty file or a file of the wrong kind gives an error.
- An existing output file changes only after the check of the new file. Thus a failed render keeps an old output file.
- Each render removes its temporary page and profile, also after an error. For a file that Windows holds, the removal tries again 3 times.
- A host that a signal stops must first abort the `signal` of its renders and wait for their end. Otherwise the temporary profile stays in the temporary folder.
- The browser starts with flags that stop a part of its own traffic: the background services, the updates of components and the sync.
- The flags do not stop all of it. In a run of CI, Google Chrome still sent requests to `clients2.google.com`, `accounts.google.com`, `www.google.com` and `www.gstatic.com`. With `hostPolicy`, these requests go through the policy proxy, and the policy decides on each one.

### The result

| Field | What it has |
|---|---|
| `path`, `bytes`, `browser` | The absolute path of the file, its size and the browser program. |
| `status` | The HTTP status of the page after its redirects. It is absent for a page that is not a web page. |
| `incomplete` | `true` when the file shows the page before its end. |
| `pageErrors` | The first line of each error that a script of the page did not catch, 20 at most. |
| `noFileFrom` | The browser that made no file, so the next one made it. |

### The errors

An error of the browser, of the page or of its file is a `BrowserError` with a `code`:

| Code | What occurred |
|---|---|
| `NO_BROWSER` | The search found no browser. |
| `NOT_STARTED` | The browser program did not start. |
| `TIMEOUT` | The time limit ended the work. |
| `CANCELLED` | A signal ended the work. |
| `EXITED` | The browser ended by itself. The class is `BrowserExitError`, with the field `exitCode`. |
| `NO_FILE` | The browser made no file, or an empty file. |
| `BAD_FILE` | The browser made a file of a different kind. |
| `NOT_LOADED` | The page did not load. |
| `BAD_STATUS` | The server gave a status that is not a success, and `answer` is `"ok"`. |
| `POLICY_BYPASSED` | No request went through the policy proxy. |
| `CLOSED` | The session, the page or the connection is closed. |

A wrong option gives a plain `Error` or a `RangeError` with no code. A call that the browser refuses gives a `CdpError` with the number of the protocol.

The text of an error has the origin and the path of a page, and not its query, because a query can have a secret. The field `address` has the full address. The field is not enumerable, so a log of the error does not print it.

### The traces, the metrics and the log records

The signals go through the API of OpenTelemetry, so the host selects the SDK. No signal has an address, a path of a file, an argument or the text of an error.

- Each render is one span, `browser render`, and each page of a session is one span, `browser page`. They have the kind, the format, the size and `error.type`.
- Each start of a browser is one command span of `@procedures/shell`.
- The histograms `browser.render.duration` and `browser.page.duration` have the time of each render and of each page, in seconds.
- The counter `browser.render.no_file` counts the browsers that ended with no file.
- A WARN record tells that the next browser starts, that a temporary folder stays, or that a listener failed.

## The host policy

A check of the address before the render is not enough. A redirect, a resource of the page or a second DNS answer can reach a local address. The option `hostPolicy` applies the policy to each request of the browser.

```ts
import { createHostPolicy } from "@procedures/http";
import { renderScreenshotBytes } from "@procedures/browser";

const { data } = await renderScreenshotBytes({
  url: "https://news.example/",
  format: "jpeg",
  hostPolicy: createHostPolicy({ allow: ["cdn.intranet.example"] }),
  onHostRefusal: (refusal) => console.warn(refusal.method, refusal.target, refusal.reason),
});
```

- The run starts the policy proxy of `@procedures/http` (`startPolicyProxy`) before the browser. The proxy stops at the end of the run, also after an error.
- The proxy gives the status 403 to each host that the policy refuses. The browser shows an error for that request.
- `DEFAULT_HOST_POLICY` of `@procedures/http` lets the browser reach each public host, and no other host.
- The option applies to each render, and to each page of a session.
- A Chrome or Edge policy of the computer (`ProxySettings` or `ProxyMode`) replaces the flag `--proxy-server`, and the browser gives no error. Thus the run counts the requests of the proxy.
- When the page is an `http:` or `https:` URL and the proxy gets no request, the render fails. The page of an `html` or `file` source can have no request, so this check does not apply to it.

`policyProxyArgs(proxyUrl)` gives the flags of the browser. They come before the flags of `args`:

| Flag | What it does |
|---|---|
| `--proxy-server=<url of the proxy>` | The browser sends each `http:`, `https:`, `ws:` and `wss:` request to the proxy. The proxy resolves the names, not the browser. |
| `--proxy-bypass-list=<-loopback>` | The browser also sends the requests for `localhost`, the loopback addresses and the link-local addresses to the proxy. |
| `--disable-quic` | The browser does not use QUIC, so no request goes over UDP around the proxy. |
| `--force-webrtc-ip-handling-policy=disable_non_proxied_udp` | WebRTC does not use UDP, and does not show a local address. |
| `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1` | The browser does no DNS look-up. The only exception is the address of the proxy. |

- With `hostPolicy`, `args` cannot have a flag that can undo these flags. The run gives an error before it starts the browser.
- These flags are `--proxy-server`, `--proxy-bypass-list`, `--no-proxy-server`, `--proxy-pac-url`, `--proxy-auto-detect`, `--use-system-proxy-resolver` and `--winhttp-proxy-resolver`.
- The other flags are `--enable-quic`, `--origin-to-force-quic-on`, `--force-webrtc-ip-handling-policy`, `--host-resolver-rules` and `--host-rules`.
- The check finds a flag with the prefix `--`, `-` or `/`, and ignores the letter case. It refuses an argument with white space at its start or its end.
- WebTransport fails through a proxy, so a page cannot use it.
- The sources of the flags are the Chromium documents `net/docs/proxy.md`, `chrome_switches.h`, `network_switch_list.h`, `network_switches.cc`, `content_switches.cc` and `webrtc_ip_handling_policy.h`.

## The browser

`findBrowser(options)` gives the path of the browser program, or `undefined`. The search uses the first of these:

1. The option `executable`.
2. The environment variable `BROWSER_PROGRAM`, then its old name `PDF_BROWSER`, then `CHROME_PATH`. The search reads `PDF_BROWSER` until 2027-12-31.
3. On Windows: Chrome in `Program Files`, `Program Files (x86)` and `LOCALAPPDATA`, then Chromium in `LOCALAPPDATA`. Then Edge in `Program Files (x86)` and `Program Files`. Edge 158 on Windows makes no PDF file (issue client#756).
4. On macOS: the app bundles of Chrome, Edge and Chromium in `/Applications` and `~/Applications`.
5. The `PATH`: `google-chrome`, `google-chrome-stable`, `chromium`, `chromium-browser`, `microsoft-edge` and `microsoft-edge-stable`. On Windows, `chrome.exe` and `msedge.exe`.

- The rules 3 and 5 accept only a file that this process can start. A folder with the name of a browser is not a browser.
- The option `only` selects the browsers, for example `["edge"]`. The search then reads no variable of rule 2.
- When the search finds no browser, each render gives an error that names `BROWSER_PROGRAM`.
- CI runs the tests on Linux and Windows. The rules for macOS have unit tests only: no job starts a browser on macOS.

A caller that wants only the path of the browser imports the entry `@procedures/browser/find`. It has the search, and it does not load the renders:

```ts
import { findBrowser } from "@procedures/browser/find";

console.log(findBrowser() ?? "no browser");
```

### The browser of a Playwright script

`launchChromium(chromium, options)` starts a browser for a script that uses Playwright. The caller gives the `chromium` object, so this package does not depend on Playwright.

```ts
import { chromium } from "playwright";
import { launchChromium } from "@procedures/browser";

const browser = await launchChromium(chromium, { launch: { headless: true } });
```

1. The helper starts the bundled build of Playwright.
2. When that build does not start, the helper tries each browser that `findBrowsers` gives, in order.
3. When no browser starts, it throws a `BrowserLaunchError`. The message names the wanted build, each installed build and the system browsers. The field `facts` has the same data, and `facts.failures` has the error of each browser in order. The cause is the first of them.

With `channel` or `executablePath` in `launch`, the first try is the browser of the caller, and its failure has `requested: true`. The function `onFallback` gets each start that failed before a next try. The last failure has no next try, so only the error and its `facts.failures` have it.

`chromiumBuilds(names)` gives the Chromium builds of a folder listing. `playwrightBrowsersFolder(options)` gives the folder of the builds. With an SDK of OpenTelemetry, each launch is one span, `browser launch`. The span names the browser that started, and it has no path. Each failed start before a next try is one event of the span, `browser.launch.fallback`. When no browser starts, the span has the status of an error.

### The screenshots of a plan with Playwright

`takeShots(plan, options)` takes the screenshots of many pages of one site, in one browser of Playwright.

```ts
import { chromium } from "playwright";
import { launchChromium, takeShots, type PageShot } from "@procedures/browser";

const plan: PageShot[] = [
  { page: "/", width: 1280, height: 800, file: "shots/home.png" },
  { page: "/help/", width: 390, height: 844, scale: 2, file: "shots/help.png", answer: "ok" },
];
const { taken, failures, away } = await takeShots(plan, { site: "http://127.0.0.1:8080", launch: () => launchChromium(chromium) });
```

- The function writes each file in one step. A shot that fails keeps its old file, and the next shot starts.
- A file with the extension `.jpg` or `.jpeg` is a JPEG picture. Each other file is a PNG picture.
- The `site` can have a base path, for example `https://pages.example/docs/`. With `keepBasePath: true`, the path of each page comes after it. With no value, a page that starts with `/` is at the root of the host.
- With `answer: "ok"`, a page with a bad status gives no file. With no value, the shot shows the error page.
- `away` is true when the site does not answer the first shot. Then the function does not try the other shots.
- `failures` has the shot, the kind (`status`, `away` or `failed`) and one line for a person. `onFailure` gets each one when it occurs. An error of `onFailure` does not stop the plan.
- With an SDK of OpenTelemetry, the plan is one span, `browser shots`, with one child `browser shot` for each shot. No span has an address.
- After its load, a page gets `idleMs` (6 seconds) to read its data. The wait ends early when the page has no open request for 500 milliseconds.
- A page that follows its server keeps one request open, so each picture takes the whole `idleMs`. Name such streams with `isStream(url)`, and the wait does not count them.

`watchNetwork(page, options)` gives the same wait to a test or a script. Call it before the page loads:

```ts
const network = watchNetwork(page, { isStream: ({ pathname }) => pathname === "/events" });
await page.goto("http://127.0.0.1:8080/");
const quiet = await network.quiet(6_000); // false when the time ended first
network.close(); // removes the listeners from the page
```

An error of `isStream` comes from `quiet`, and not from the event of the page.

### Microsoft Edge only

`findEdge(options)` gives the path of Microsoft Edge, or `undefined`. It ignores the variables that name a program, because they can name a different browser. It is `findBrowser` with `only: ["edge"]`.

### The next browser of a render

`findBrowsers(options)` gives each browser program in the same order, and each program one time. A browser that rule 1 or rule 2 names is the only one.

A browser can end and make no file. Edge does this during an update, with the exit code 0. Then the render starts the next browser one time, for each exit code:

- The field `noFileFrom` of the result names the browser that made no file. The field is absent for a usual render.
- When the second browser also fails, the error names the two browsers and the cause of each.
- The second try has its own time limit. Thus a render can use two times the option `timeout`.
- A time-out, a cancel, a start error and a file of a wrong format do not start the next browser.
- A session (`openBrowserSession`) uses one browser. It does not start the next one.

## The bookmarks of the profiles

```ts
import { homedir } from "node:os";
import { browserDataFolders, findBookmarkFiles, readBookmarkFile } from "@procedures/browser";

const files = await findBookmarkFiles(browserDataFolders(process.platform, process.env, homedir()));
for (const file of files) console.log(file.id, file.browser, file.name, file.kind, file.size);
const first = files[0] === undefined ? undefined : await readBookmarkFile(files[0]);
```

- `browserDataFolders(platform, env, home, browsers)` gives the folder of the user data of each browser on Windows, macOS and Linux. It reads no file.
- The browsers are `chrome`, `edge` and `chromium` (`PROFILE_BROWSERS`), the browsers that `findBrowser` finds. The argument `browsers` selects some of them.
- On Linux, the folders of a snap and of a Flatpak come after the usual ones. Two of their keys are `chromium-snap` and `chrome-flatpak`.
- An environment variable that is empty or has a relative path does not count.
- `findBookmarkFiles(folders, files)` finds the files `Bookmarks` and `AccountBookmarks` of each profile. It reads the names and the folders of the profiles from the file `Local State`, up to 16 MB. Each folder has the key of its browser, so a caller can add the folder of another Chromium browser.
- The files come in the order of the folders. In a folder, `Default` comes first, then `Profile <n>` by the number. The guest and system profiles have no bookmarks.
- The id of a file is `<browser>:<profile folder>:<file name>`, for example `edge:Default:Bookmarks`. The files of two browsers have different ids. A host can give the id and the name to a page, and keep the path.
- Each file has its `path` and its `size` in bytes at the time of the search.
- `readBookmarkFile(file, files, options)` reads and parses a file. It reads the size again, and refuses a file over `MAX_BOOKMARKS_BYTES` before the read. The default prefix of the keys is the id of the file and a colon.
- The argument `files` is the file access. The default is `diskFileAccess`. A test gives files in memory.
- `diskFileAccess.list` gives no names for each error: a missing folder, and also a folder that it cannot read (`EACCES`).

`parseChromeBookmarks(value, options)` reads the JSON of a bookmarks file. Chrome, Edge and Chromium write the same format. The parser gives the root folders, each with its folders and its sites.

- Each site has its address, its title, the time when the user added it, and the names of its folders as `path`.
- The parser keeps only the `http` and `https` addresses with a host. The count `skipped` tells how many other bookmarks the file has.
- A part that the parser cannot read gives a problem in `problems`. The parser reads the other parts.
- The key of a folder is its `guid`, else its `id`, else its place in the file. A second folder with a used key also gets its place. The place is the name of its root and the index of each child. Thus each folder of a file has a different key.
- The option `prefix` goes before each key of a folder. Give two files different prefixes, so that their keys are different.
- The roots of Chrome come first. The roots with other names come after them, in the order of their code units. Thus each runtime gives the same parse.
- The parser reads 100 folders deep at most (`MAX_BOOKMARK_DEPTH`). A deeper folder gives a problem.
- A value with no object `roots` is not a bookmarks file. Then the parser throws.
- `MAX_BOOKMARKS_BYTES` is the largest bookmarks file: 64 MB. `readBookmarkFile` applies it. A page that reads a file of its own examines the size before the read.

### The entry for a page

The entry `@procedures/browser/bookmarks` imports no Node built-in, so a page can use it. It has the parser and its types, not the search.

```ts
import { parseChromeBookmarks, type ChromeBookmarks } from "@procedures/browser/bookmarks";

const read: ChromeBookmarks = parseChromeBookmarks(JSON.parse(await chosenFile.text()), { prefix: "file:1:" });
```

## The other functions

- `browserCandidates(platform, env, only)` gives the paths that the search examines.
- `pdfArgs(page, output, profile, extra)` and `screenshotArgs(page, output, profile, size, budget, extra)` give the argv of a call with `runner`. They are deprecated with that option.
- `screenshotFormatOf(output, format)` gives the format of a screenshot.
- `isPdfFile(path)` tells if a file has the header `%PDF` in its first 1024 bytes. `pdfPageCount` has the same rule.
- `isImageFile(path, format)` tells if a file starts with the signature of a PNG, JPEG or WebP file.
- `chromeTime(value)` gives the ISO 8601 time of a Chrome time: a text of the microseconds from 1601-01-01.
- `profileNames(localState)` gives the name of each profile from the JSON of the file `Local State`.
